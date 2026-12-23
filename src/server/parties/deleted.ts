import { Prisma } from "@/generated/prisma/client";

export type DeletableParty = "customer" | "supplier";

// A party that already reached the accounts cannot be erased, because its
// issued orders and vouchers must stay readable. Its deletion is recorded in
// the audit log, and every directory leaves it out from then on.
export function listedParty(kind: DeletableParty, alias: Prisma.Sql) {
  return Prisma.sql`(${alias}.is_active OR NOT EXISTS (
    SELECT 1 FROM audit_logs AS erased
    WHERE erased.target_type = ${kind}
      AND erased.target_id = ${alias}.id::text
      AND erased.action = ${`${kind}.delete`}
      AND erased.outcome = 'SUCCESS'
  ))`;
}

export async function deletedPartyIds(
  database: Prisma.TransactionClient,
  kind: DeletableParty,
) {
  const rows = await database.auditLog.findMany({
    where: {
      targetType: kind,
      action: `${kind}.delete`,
      outcome: "SUCCESS",
    },
    select: { targetId: true },
  });
  return rows.flatMap(({ targetId }) => (targetId ? [targetId] : []));
}

export async function isDeletedParty(
  database: Prisma.TransactionClient,
  kind: DeletableParty,
  id: string,
) {
  const event = await database.auditLog.findFirst({
    where: {
      targetType: kind,
      targetId: id.toLowerCase(),
      action: `${kind}.delete`,
      outcome: "SUCCESS",
    },
    select: { id: true },
  });
  return event !== null;
}
