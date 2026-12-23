import { z } from "zod";
import { requirePermission } from "@/domain/permissions";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import { lockVoucher, voidLockedPayment } from "../account/payments";
import {
  requireLivePermission,
  type LivePrincipal,
} from "../auth/live-principal";
import { lockDispatchParties } from "../orders/dispatch-parties";
import { voidLockedOrders, type CurrentOrder } from "../orders/mutations";
import { appendAuditEvent } from "../repositories/audit-log";
import { lockOpenBusinessMonths } from "../repositories/periods";
import { isDeletedParty, type DeletableParty } from "./deleted";

export type DeletableRecord = DeletableParty | "mine";
export type RecordEntries = {
  orders: number;
  vouchers: number;
  deliveries: number;
};

type RequestContext = { requestId: string; ipAddress?: string };

export class RecordDeleteError extends Error {
  constructor(
    readonly code: "missing" | "inUse" | "changed",
    readonly entries?: RecordEntries,
  ) {
    super(code);
    this.name = "RecordDeleteError";
  }
}

const tables = {
  customer: Prisma.sql`customers`,
  supplier: Prisma.sql`suppliers`,
  mine: Prisma.sql`mines`,
} satisfies Record<DeletableRecord, Prisma.Sql>;

const deletionReason = {
  customer: "Customer deleted",
  supplier: "Supplier deleted",
} satisfies Record<DeletableParty, string>;

const openStatuses = ["POSTED", "RECEIVED", "DEPOSITED", "CLEARED"] as const;

function partyWhere(kind: DeletableParty, id: string) {
  return kind === "customer" ? { customerId: id } : { supplierId: id };
}

async function isUsed(
  tx: Prisma.TransactionClient,
  kind: DeletableRecord,
  id: string,
) {
  const select = { id: true } as const;
  if (kind === "mine") {
    const mineId = id;
    return Boolean(
      (await tx.order.findFirst({ where: { mineId }, select })) ??
      (await tx.orderRevision.findFirst({ where: { mineId }, select })),
    );
  }
  const party = partyWhere(kind, id);
  return Boolean(
    (await tx.order.findFirst({ where: party, select })) ??
    (await tx.orderRevision.findFirst({ where: party, select })) ??
    (await tx.payment.findFirst({ where: party, select })) ??
    (await tx.ledgerEntry.findFirst({ where: party, select })) ??
    (kind === "customer"
      ? await tx.deliveryRecord.findFirst({
          where: { customerId: id },
          select,
        })
      : null),
  );
}

async function countEntries(
  tx: Prisma.TransactionClient,
  kind: DeletableRecord,
  id: string,
): Promise<RecordEntries> {
  if (kind === "mine") {
    const orders = await tx.order.count({
      where: { mineId: id, status: { not: "VOIDED" } },
    });
    return { orders, vouchers: 0, deliveries: 0 };
  }
  const party = partyWhere(kind, id);
  return {
    orders: await tx.order.count({
      where: { ...party, status: { not: "VOIDED" } },
    }),
    vouchers: await tx.payment.count({
      where: { ...party, status: { in: [...openStatuses] } },
    }),
    deliveries:
      kind === "customer"
        ? await tx.deliveryRecord.count({ where: { customerId: id } })
        : 0,
  };
}

async function readRecord(
  tx: Prisma.TransactionClient,
  kind: DeletableRecord,
  id: string,
) {
  const [record] = await tx.$queryRaw<{ code: string; name: string }[]>`
    SELECT code, name FROM ${tables[kind]} WHERE id = ${id}::uuid FOR UPDATE
  `;
  if (!record || (kind !== "mine" && (await isDeletedParty(tx, kind, id))))
    throw new RecordDeleteError("missing");
  return record;
}

async function eraseRecord(
  tx: Prisma.TransactionClient,
  kind: DeletableRecord,
  id: string,
) {
  if (kind === "customer") {
    await tx.notification.deleteMany({ where: { customerId: id } });
    await tx.customer.delete({ where: { id }, select: { id: true } });
  } else if (kind === "supplier") {
    await tx.notification.deleteMany({ where: { supplierId: id } });
    await tx.mine.deleteMany({ where: { supplierId: id } });
    await tx.supplier.delete({ where: { id }, select: { id: true } });
  } else {
    await tx.mine.delete({ where: { id }, select: { id: true } });
  }
}

function openEntries(
  tx: Prisma.TransactionClient,
  kind: DeletableParty,
  id: string,
) {
  const party = partyWhere(kind, id);
  return Promise.all([
    tx.order.findMany({
      where: { ...party, status: { not: "VOIDED" } },
      include: { currentRevision: true },
      orderBy: { id: "asc" },
    }),
    tx.payment.findMany({
      where: { ...party, status: { in: [...openStatuses] } },
      orderBy: { id: "asc" },
      select: {
        id: true,
        businessDate: true,
        chequeEvents: {
          orderBy: [{ businessDate: "desc" }, { id: "desc" }],
          take: 1,
          select: { businessDate: true },
        },
      },
    }),
    // Opening balances and manual adjustments.
    tx.ledgerEntry.findMany({
      where: {
        ...party,
        orderRevisionId: null,
        paymentId: null,
        reversesId: null,
        reversal: { is: null },
      },
      orderBy: { id: "asc" },
      select: { id: true, kind: true, businessDate: true, amount: true },
    }),
  ]);
}

type OpenEntries = Awaited<ReturnType<typeof openEntries>>;

function voidDate(payment: OpenEntries[1][number]) {
  return payment.chequeEvents[0]?.businessDate ?? payment.businessDate;
}

function identity([orders, payments, balances]: OpenEntries) {
  return JSON.stringify([
    orders.map(({ id, currentRevisionNo }) => [id, currentRevisionNo]),
    payments.map((payment) => [payment.id, voidDate(payment)]),
    balances.map(({ id }) => String(id)),
  ]);
}

async function removeEntries(
  tx: Prisma.TransactionClient,
  actor: LivePrincipal,
  context: RequestContext,
  kind: DeletableParty,
  id: string,
  now: Date,
) {
  const reason = deletionReason[kind];
  const before = await openEntries(tx, kind, id);
  const [orders, payments, balances] = before;
  const dates = [
    ...orders.map(({ businessDate }) => businessDate),
    ...payments.map(voidDate),
    ...balances.map(({ businessDate }) => businessDate),
  ];
  // Months, orders, and parties are locked in the same order as postings.
  if (dates.length) await lockOpenBusinessMonths(tx, dates);
  if (orders.length)
    await tx.$queryRaw`
      SELECT id FROM orders
      WHERE id IN (${Prisma.join(orders.map((order) => Prisma.sql`${order.id}::uuid`))})
      ORDER BY id FOR UPDATE
    `;
  await lockDispatchParties(tx, orders);
  const record = await readRecord(tx, kind, id);
  if (identity(await openEntries(tx, kind, id)) !== identity(before))
    throw new RecordDeleteError("changed");

  await voidLockedOrders(
    tx,
    actor,
    context,
    orders.map((order): CurrentOrder => {
      if (!order.currentRevision)
        throw new Error("An order is missing its current details.");
      return { ...order, currentRevision: order.currentRevision };
    }),
    reason,
  );
  for (const payment of payments) {
    const voucher = await lockVoucher(tx, payment.id);
    await voidLockedPayment(tx, actor, context, voucher, {
      date: voidDate(payment),
      reason,
      now,
    });
  }
  if (balances.length)
    await tx.ledgerEntry.createMany({
      data: balances.map((entry) => ({
        ...partyWhere(kind, id),
        kind: entry.kind,
        businessDate: entry.businessDate,
        amount: entry.amount.negated().toFixed(2),
        reversesId: entry.id,
        reason,
        actorId: actor.userId,
      })),
    });
  let deliveries = 0;
  if (kind === "customer") {
    await tx.deliveryPickup.deleteMany({
      where: { deliveryRecord: { customerId: id } },
    });
    ({ count: deliveries } = await tx.deliveryRecord.deleteMany({
      where: { customerId: id },
    }));
    await tx.notification.deleteMany({ where: { customerId: id } });
    await tx.customer.update({
      where: { id },
      data: { isActive: false, updatedById: actor.userId },
      select: { id: true },
    });
  } else {
    await tx.notification.deleteMany({ where: { supplierId: id } });
    await tx.supplier.update({
      where: { id },
      data: { isActive: false, updatedById: actor.userId },
      select: { id: true },
    });
  }
  return {
    record,
    entries: {
      orders: orders.length,
      vouchers: payments.length,
      deliveries,
    } satisfies RecordEntries,
  };
}

// A record that never reached an order, payment, balance, or delivery is
// erased. A customer or supplier with entries is deleted together with them,
// but only when the Owner has confirmed the counts.
export async function deleteRecord(
  database: PrismaClient,
  actor: LivePrincipal,
  context: RequestContext,
  kind: DeletableRecord,
  id: string,
  { withEntries = false, now = new Date() } = {},
) {
  requirePermission(actor, "parties.delete");
  if (!z.uuid().safeParse(id).success) throw new RecordDeleteError("missing");
  const audit = (
    tx: Prisma.TransactionClient,
    record: { code: string; name: string },
    entries?: RecordEntries,
  ) =>
    appendAuditEvent(tx, {
      ...context,
      actor: { type: "USER", id: actor.userId },
      area: kind === "customer" ? "customers" : "suppliers",
      action: `${kind}.delete`,
      targetType: kind,
      targetId: id.toLowerCase(),
      outcome: "SUCCESS",
      before: { code: record.code, name: record.name, ...entries },
    });
  try {
    await database.$transaction(
      async (tx) => {
        await requireLivePermission(tx, actor, "parties.delete");
        if (withEntries && kind !== "mine" && (await isUsed(tx, kind, id))) {
          const { record, entries } = await removeEntries(
            tx,
            actor,
            context,
            kind,
            id,
            now,
          );
          await audit(tx, record, entries);
          return;
        }
        const record = await readRecord(tx, kind, id);
        if (await isUsed(tx, kind, id))
          throw new RecordDeleteError(
            "inUse",
            await countEntries(tx, kind, id),
          );
        await eraseRecord(tx, kind, id);
        await audit(tx, record);
      },
      { maxWait: 10_000, timeout: 120_000 },
    );
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    )
      throw new RecordDeleteError("inUse");
    throw error;
  }
}
