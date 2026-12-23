import { z } from "zod";
import { requirePermission } from "@/domain/permissions";
import { Prisma, type PrismaClient } from "@/generated/prisma/client";
import {
  requireLivePermission,
  type LivePrincipal,
} from "../auth/live-principal";
import { appendAuditEvent } from "../repositories/audit-log";

export type DeletableRecord = "customer" | "supplier" | "mine";

export class RecordDeleteError extends Error {
  constructor(readonly code: "missing" | "inUse") {
    super(code);
    this.name = "RecordDeleteError";
  }
}

const tables = {
  customer: Prisma.sql`customers`,
  supplier: Prisma.sql`suppliers`,
  mine: Prisma.sql`mines`,
} satisfies Record<DeletableRecord, Prisma.Sql>;

async function isUsed(
  tx: Prisma.TransactionClient,
  kind: DeletableRecord,
  id: string,
) {
  if (kind === "mine") {
    const mineId = id;
    return Boolean(
      (await tx.order.findFirst({ where: { mineId }, select: { id: true } })) ??
      (await tx.orderRevision.findFirst({
        where: { mineId },
        select: { id: true },
      })),
    );
  }
  const party = kind === "customer" ? { customerId: id } : { supplierId: id };
  const select = { id: true } as const;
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

// Only a record that never reached an order, payment, balance, or delivery can
// be erased. Anything else is part of the accounts and is made inactive.
export async function deleteRecord(
  database: PrismaClient,
  actor: LivePrincipal,
  context: { requestId: string; ipAddress?: string },
  kind: DeletableRecord,
  id: string,
) {
  requirePermission(actor, "parties.delete");
  if (!z.uuid().safeParse(id).success) throw new RecordDeleteError("missing");
  try {
    await database.$transaction(async (tx) => {
      await requireLivePermission(tx, actor, "parties.delete");
      const [record] = await tx.$queryRaw<{ code: string; name: string }[]>`
        SELECT code, name FROM ${tables[kind]} WHERE id = ${id}::uuid FOR UPDATE
      `;
      if (!record) throw new RecordDeleteError("missing");
      if (await isUsed(tx, kind, id)) throw new RecordDeleteError("inUse");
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
      await appendAuditEvent(tx, {
        ...context,
        actor: { type: "USER", id: actor.userId },
        area: kind === "customer" ? "customers" : "suppliers",
        action: `${kind}.delete`,
        targetType: kind,
        targetId: id,
        outcome: "SUCCESS",
        before: { code: record.code, name: record.name },
      });
    });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2003"
    )
      throw new RecordDeleteError("inUse");
    throw error;
  }
}
