import { parseBusinessDate } from "@/domain/business-date";
import { requirePermission, type PermissionActor } from "@/domain/permissions";
import {
  Prisma,
  type PaymentMethod,
  type PrismaClient,
} from "@/generated/prisma/client";

export type TradePaymentFilters = {
  period: { from?: string | null; to?: string | null };
  partyId?: string;
};

const recentLimit = 25;
const reversed = ["VOIDED", "BOUNCED"] as const;

const paymentFields = {
  id: true,
  voucherNo: true,
  businessDate: true,
  method: true,
  bankName: true,
  referenceNo: true,
  amount: true,
  notes: true,
  status: true,
  customer: { select: { name: true } },
  supplier: { select: { name: true } },
} as const satisfies Prisma.PaymentSelect;

// How the money moved for one side of the business: paid to suppliers for
// purchases, or received from customers for sales.
export async function readTradePayments(
  database: PrismaClient,
  actor: PermissionActor,
  side: "buy" | "sell",
  { period, partyId }: TradePaymentFilters,
) {
  requirePermission(actor, "account.view");
  const where = {
    direction: side === "buy" ? "OUT" : "IN",
    status: { notIn: [...reversed] },
    businessDate: {
      gte: period.from ? parseBusinessDate(period.from) : undefined,
      lte: period.to ? parseBusinessDate(period.to) : undefined,
    },
    ...(partyId
      ? side === "buy"
        ? { supplierId: partyId }
        : { customerId: partyId }
      : {}),
  } satisfies Prisma.PaymentWhereInput;
  const [groups, records] = await Promise.all([
    database.payment.groupBy({
      by: ["method"],
      where,
      _sum: { amount: true },
      _count: true,
    }),
    database.payment.findMany({
      where,
      orderBy: [{ businessDate: "desc" }, { ordinal: "desc" }],
      take: recentLimit,
      select: paymentFields,
    }),
  ]);
  const total = (matches: (method: PaymentMethod) => boolean) =>
    groups
      .filter(({ method }) => matches(method))
      .reduce(
        (sum, { _sum }) => sum.plus(_sum.amount ?? 0),
        new Prisma.Decimal(0),
      )
      .toFixed(2);
  return {
    cash: total((method) => method === "CASH"),
    bank: total((method) => method !== "CASH" && method !== "ADJUSTMENT"),
    adjustments: total((method) => method === "ADJUSTMENT"),
    count: groups.reduce((sum, { _count }) => sum + _count, 0),
    rows: records.map(
      ({ customer, supplier, businessDate, amount, ...payment }) => ({
        ...payment,
        party: (supplier ?? customer)?.name ?? "",
        businessDate: businessDate.toISOString().slice(0, 10),
        amount: amount.toFixed(2),
      }),
    ),
  };
}

export type OrderPayment = { method: PaymentMethod; amount: string };

// Payments made with an order's Pay or Receive link carry its number in the
// notes. That is what ties a voucher to one truck.
export async function readOrderPayments(
  database: PrismaClient,
  actor: PermissionActor,
  side: "buy" | "sell",
  orders: readonly { orderNo: string; partyId: string }[],
) {
  requirePermission(actor, "account.view");
  const found = new Map<string, OrderPayment[]>();
  if (!orders.length) return found;
  const parties = [...new Set(orders.map(({ partyId }) => partyId))];
  const records = await database.payment.findMany({
    where: {
      direction: side === "buy" ? "OUT" : "IN",
      status: { notIn: [...reversed] },
      ...(side === "buy"
        ? { supplierId: { in: parties } }
        : { customerId: { in: parties } }),
      OR: orders.map(({ orderNo }) => ({ notes: { contains: orderNo } })),
    },
    orderBy: { ordinal: "asc" },
    select: {
      method: true,
      amount: true,
      notes: true,
      customerId: true,
      supplierId: true,
    },
  });
  for (const { orderNo, partyId } of orders) {
    const mentions = new RegExp(`(?:^|[^\\w-])${orderNo}(?![\\w-])`);
    const payments = records
      .filter(
        ({ notes, customerId, supplierId }) =>
          (supplierId ?? customerId) === partyId && mentions.test(notes ?? ""),
      )
      .map(({ method, amount }) => ({ method, amount: amount.toFixed(2) }));
    if (payments.length) found.set(orderNo, payments);
  }
  return found;
}
