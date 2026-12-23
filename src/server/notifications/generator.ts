import { Decimal } from "decimal.js";
import { todayBusinessDate } from "@/domain/business-date";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import type { NotificationType } from "@/generated/prisma/enums";
import type { PrismaClient } from "@/generated/prisma/client";
import { partyBalancesQuery } from "../repositories/party-ledger-rollups";
import { readDocumentDisplayPreferences } from "../settings/company";

type Alert = { partyId: string; title: string; message: string };

// Keep one open alert per party. Amounts follow the current records, and an
// alert closes when nothing is due or its entries were deleted.
async function syncAlerts(
  database: PrismaClient,
  type: NotificationType,
  party: "customerId" | "supplierId",
  alerts: Alert[],
) {
  const open = await database.notification.findMany({
    where: { type, isDismissed: false },
    orderBy: { id: "asc" },
    select: {
      id: true,
      customerId: true,
      supplierId: true,
      title: true,
      message: true,
    },
  });
  const due = new Map(alerts.map((alert) => [alert.partyId, alert]));
  const covered = new Set<string>();
  const closed: bigint[] = [];
  for (const existing of open) {
    const partyId = existing[party];
    const alert = partyId ? due.get(partyId) : undefined;
    if (!partyId || !alert || covered.has(partyId)) {
      closed.push(existing.id);
      continue;
    }
    covered.add(partyId);
    if (existing.message !== alert.message || existing.title !== alert.title) {
      await database.notification.update({
        where: { id: existing.id },
        data: { title: alert.title, message: alert.message },
        select: { id: true },
      });
    }
  }
  if (closed.length > 0) {
    await database.notification.updateMany({
      where: { id: { in: closed } },
      data: { isDismissed: true },
    });
  }
  const created = alerts.filter(({ partyId }) => !covered.has(partyId));
  if (created.length > 0) {
    await database.notification.createMany({
      data: created.map(({ partyId, title, message }) => ({
        type,
        [party]: partyId,
        title,
        message,
      })),
    });
  }
}

export async function syncSystemNotifications(
  database: PrismaClient,
  today: string = todayBusinessDate(),
) {
  const preferences = await readDocumentDisplayPreferences(database);

  // 1. Customer balances still to receive
  const customerDues = await database.$queryRaw<
    Array<{ id: string; name: string; code: string; balance: string }>
  >`
    SELECT c.id, c.name, c.code, b.balance::text
    FROM (${partyBalancesQuery(today)}) AS b
    JOIN customers AS c ON c.id = b.customer_id
    WHERE b.balance > 0
    ORDER BY c.name_key, c.id
  `;
  await syncAlerts(
    database,
    "CUSTOMER_OVERDUE",
    "customerId",
    customerDues.map(({ id, name, code, balance }) => ({
      partyId: id,
      title: `Receivable Due: ${name} (${code})`,
      message: `Customer ${name} has an outstanding unpaid balance of ${formatCurrency(balance, preferences)}. Please follow up for collection.`,
    })),
  );

  // 2. Supplier / miner balances still to pay
  const supplierDues = await database.$queryRaw<
    Array<{ supplier_id: string; balance: string }>
  >`
    SELECT supplier_id, balance::text
    FROM (${partyBalancesQuery(today)}) AS b
    WHERE supplier_id IS NOT NULL AND balance > 0
  `;
  const suppliers = await database.supplier.findMany({
    where: { id: { in: supplierDues.map((due) => due.supplier_id) } },
    orderBy: [{ nameKey: "asc" }, { id: "asc" }],
    select: {
      id: true,
      name: true,
      mines: {
        where: { isActive: true },
        select: { name: true },
        orderBy: { codeKey: "asc" },
      },
    },
  });
  const payable = new Map(
    supplierDues.map((due) => [due.supplier_id, due.balance]),
  );
  await syncAlerts(
    database,
    "SUPPLIER_OVERDUE",
    "supplierId",
    suppliers.map(({ id, name, mines }) => {
      const mineNames =
        mines.length > 0
          ? ` (Mines: ${mines.map((mine) => mine.name).join(", ")})`
          : "";
      return {
        partyId: id,
        title: `Payable Due: ${name}${mineNames}`.slice(0, 250),
        message: `You owe ${name} an outstanding payable amount of ${formatCurrency(payable.get(id) ?? "0", preferences)} for coal purchases. Payment is due.`,
      };
    }),
  );

  // 3. Coal a customer bought and has not collected yet
  const pendingDeliveries = await database.deliveryRecord.findMany({
    where: { isComplete: false },
    select: {
      orderedWeight: true,
      deliveredWeight: true,
      customer: { select: { id: true, name: true } },
    },
  });
  const awaiting = new Map<string, { name: string; weight: Decimal }>();
  for (const {
    customer,
    orderedWeight,
    deliveredWeight,
  } of pendingDeliveries) {
    const remaining = new Decimal(orderedWeight.toString()).minus(
      deliveredWeight.toString(),
    );
    if (remaining.lte(0)) continue;
    const total = awaiting.get(customer.id)?.weight ?? new Decimal(0);
    awaiting.set(customer.id, {
      name: customer.name,
      weight: total.plus(remaining),
    });
  }
  await syncAlerts(
    database,
    "DELIVERY_PENDING",
    "customerId",
    Array.from(awaiting, ([partyId, { name, weight }]) => ({
      partyId,
      title: `Pending Pickup: ${name}`,
      message: `Customer ${name} has ${formatDecimal(weight.toFixed(3), 3, preferences.numberFormat)} TON of purchased coal remaining at yard awaiting pickup.`,
    })),
  );
}
