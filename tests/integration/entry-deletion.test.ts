import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PermissionDenied } from "../../src/domain/permissions";
import type { RoleCode } from "../../src/generated/prisma/client";
import { createPayment, voidPayment } from "../../src/server/account/payments";
import { readAccountWorkspace } from "../../src/server/account/workspace";
import { hashPassword } from "../../src/server/auth/password";
import type { SessionActor } from "../../src/server/auth/session";
import { createCustomer } from "../../src/server/customers";
import { makePrisma } from "../../src/server/db/connect";
import {
  createDeliveryRecord,
  deleteDeliveryPickup,
  deleteDeliveryRecord,
  recordDeliveryPickup,
  updateDeliveryRecord,
} from "../../src/server/deliveries/mutations";
import { exportDetails } from "../../src/server/details/exports";
import {
  parsePartyLedgerFilters,
  readPartyLedger,
} from "../../src/server/details/party-ledger";
import {
  createExpense,
  updateExpense,
  voidExpense,
} from "../../src/server/expenses/mutations";
import { readExpensesList } from "../../src/server/expenses/queries";
import { syncSystemNotifications } from "../../src/server/notifications/generator";
import { createOrders } from "../../src/server/orders/create";
import { voidOrder } from "../../src/server/orders/mutations";
import { deleteRecord } from "../../src/server/parties/delete";
import { mutateSupplier } from "../../src/server/parties/suppliers";

const db = makePrisma(process.env.INTEGRATION_DATABASE_URL!);
const context = { requestId: randomUUID() };
const tag = randomBytes(4).toString("hex");
const date = "2026-01-15";
let owner: SessionActor;
let accountant: SessionActor;
let bankId: string;

async function actorFor(roleCode: RoleCode, passwordHash: string) {
  const username = `delete-${randomUUID()}`;
  const now = new Date();
  const user = await db.user.create({
    data: {
      username,
      displayName: username,
      email: `${username}@example.test`,
      roleCode,
      credential: { create: { passwordHash, mustChangePassword: false } },
      sessions: {
        create: {
          tokenDigest: randomBytes(32).toString("hex"),
          issuedAt: now,
          lastUsedAt: now,
          expiresAt: new Date(now.getTime() + 60 * 60_000),
        },
      },
    },
    select: { id: true, sessions: { select: { id: true } } },
  });
  return {
    userId: user.id,
    sessionId: user.sessions[0].id,
    roleCode,
    displayName: username,
  } as SessionActor;
}

const customer = async (name: string) =>
  (
    await createCustomer(db, owner, context, {
      requestKey: randomUUID(),
      name: `${name} ${tag}`,
    })
  ).id;

const supplier = async (name: string) => {
  const { supplierId } = await mutateSupplier(db, owner, context, {
    operation: "create",
    key: randomUUID(),
    fields: { name: `${name} ${tag}` },
    defaultMine: { code: `M-${name}`, name: `Mine ${name}` },
  });
  const mine = await db.mine.findFirstOrThrow({ where: { supplierId } });
  return { supplierId, mineId: mine.id };
};

const dispatch = async (
  customerId: string,
  source: { supplierId: string; mineId: string },
  vehicleNo: string,
) =>
  (
    await createOrders(db, owner, context, {
      key: randomUUID(),
      businessDate: date,
      rows: [
        {
          customerId,
          ...source,
          vehicleNo,
          weight: "10",
          purchaseRate: "111",
          sellRate: "222",
        },
      ],
    })
  ).orderIds[0];

const ledger = (kind: "customer" | "supplier", partyId: string) =>
  readPartyLedger(db, kind, parsePartyLedgerFilters({ partyId }));

beforeAll(async () => {
  const hash = await hashPassword(randomBytes(32).toString("base64url"));
  owner = await actorFor("OWNER", hash);
  accountant = await actorFor("ACCOUNTANT", hash);
  bankId = (
    await db.bank.create({
      data: {
        name: `Cash ${tag}`,
        nameKey: `delete cash ${tag}`,
        category: "CASH",
      },
    })
  ).id;
});

afterAll(async () => {
  if (owner)
    await db.user.update({
      where: { id: owner.userId },
      data: { roleCode: "VIEWER" },
    });
  await db.$disconnect();
});

describe("deleting entries", () => {
  it("erases unused parties, keeps used ones, and allows only the Owner", async () => {
    const unused = await customer("Unused");
    await expect(
      deleteRecord(db, accountant, context, "customer", unused),
    ).rejects.toBeInstanceOf(PermissionDenied);
    await deleteRecord(db, owner, context, "customer", unused);
    expect(await db.customer.findUnique({ where: { id: unused } })).toBeNull();
    expect(
      await db.auditLog.count({
        where: { action: "customer.delete", targetId: unused },
      }),
    ).toBe(1);
    await expect(
      deleteRecord(db, owner, context, "customer", unused),
    ).rejects.toMatchObject({ code: "missing" });

    const spare = await supplier("Spare");
    await deleteRecord(db, owner, context, "supplier", spare.supplierId);
    expect(
      await db.mine.findUnique({ where: { id: spare.mineId } }),
    ).toBeNull();

    const buyer = await customer("Buyer");
    const source = await supplier("Source");
    await dispatch(buyer, source, "DEL-1");
    for (const [kind, id] of [
      ["customer", buyer],
      ["supplier", source.supplierId],
      ["mine", source.mineId],
    ] as const)
      await expect(
        deleteRecord(db, owner, context, kind, id),
      ).rejects.toMatchObject({ code: "inUse" });
  });

  it("removes a deleted order and voucher from the ledger without changing balances", async () => {
    const buyer = await customer("Ledger");
    const source = await supplier("Ledger");
    await dispatch(buyer, source, "KEEP-1");
    const mistake = await dispatch(buyer, source, "GONE-1");
    const receipt = {
      businessDate: date,
      direction: "IN",
      partyId: buyer,
      method: "CASH",
      bankId,
    } as const;
    await createPayment(db, owner, context, {
      ...receipt,
      key: randomUUID(),
      amount: "20",
    });
    const wrong = await createPayment(db, owner, context, {
      ...receipt,
      key: randomUUID(),
      amount: "500",
    });
    expect(await ledger("customer", buyer)).toMatchObject({
      matchedCount: 4,
      summary: { closingBalance: "3920.00" },
    });
    await voidOrder(db, owner, context, {
      key: randomUUID(),
      orderId: mistake,
      revisionNo: 1,
      reason: "Entered twice",
    });
    const paymentId = (
      await db.payment.findFirstOrThrow({
        where: { customerId: buyer, amount: "500" },
      })
    ).id;
    expect(wrong).toBeTruthy();
    await voidPayment(db, owner, context, {
      key: randomUUID(),
      paymentId,
      businessDate: date,
      reason: "Wrong amount",
    });
    const result = await ledger("customer", buyer);
    expect(result).toMatchObject({
      matchedCount: 2,
      summary: { closingBalance: "2200.00", entryCount: 2 },
    });
    expect(result!.rows[0].balance).toBe("2200.00");
    expect(await ledger("supplier", source.supplierId)).toMatchObject({
      matchedCount: 1,
      summary: { closingBalance: "1110.00" },
    });
    const vouchers = async (status?: "VOIDED") =>
      (
        await readAccountWorkspace(db, owner, {
          vouchers: { q: `Ledger ${tag}`, status },
        })
      ).transactions.matchedCount;
    expect(await vouchers()).toBe(1);
    expect(await vouchers("VOIDED")).toBe(1);
  });

  it("exports purchase and supply data separately", async () => {
    const buyer = await customer("Onlybuyer");
    const source = await supplier("Onlysupplier");
    await dispatch(buyer, source, "TRADE-1");
    const csv = async (side: "buy" | "sell") => {
      const response = await exportDetails(
        db,
        owner,
        side,
        new URLSearchParams({ format: "csv", q: "TRADE-1" }),
        context,
      );
      expect(response.status).toBe(200);
      return response.text();
    };
    const buy = await csv("buy");
    expect(buy).toContain("Onlysupplier");
    expect(buy).toContain("1110.00");
    expect(buy).not.toMatch(/Onlybuyer|2220\.00|222\.00|Profit|Sell/);
    const sell = await csv("sell");
    expect(sell).toContain("Onlybuyer");
    expect(sell).toContain("2220.00");
    expect(sell).not.toMatch(/Onlysupplier|1110\.00|111\.00|Profit|Purchase/);
    const pdf = await exportDetails(
      db,
      owner,
      "buy",
      new URLSearchParams({ format: "pdf", q: "TRADE-1", view: "1" }),
      context,
    );
    expect(pdf.headers.get("Content-Disposition")).toMatch(/^inline/);
  });

  it("edits and deletes expenses", async () => {
    const expense = {
      businessDate: date,
      category: "RENT",
      description: `Rent ${tag}`,
      amount: "100",
    };
    const { id } = await createExpense(db, owner, context, {
      ...expense,
      key: randomUUID(),
    });
    await updateExpense(db, accountant, context, {
      ...expense,
      key: randomUUID(),
      expenseId: id,
      amount: "125.50",
    });
    const range = { from: date, to: date };
    expect(await readExpensesList(db, owner, range)).toMatchObject({
      totalCount: 1,
      totalActiveAmount: "125.50",
    });
    await voidExpense(db, owner, context, {
      key: randomUUID(),
      expenseId: id,
      reason: "Duplicate",
    });
    expect((await readExpensesList(db, owner, range)).totalCount).toBe(0);
    expect(
      (await readExpensesList(db, owner, { ...range, deleted: true }))
        .totalCount,
    ).toBe(1);
    await expect(
      updateExpense(db, owner, context, {
        ...expense,
        key: randomUUID(),
        expenseId: id,
      }),
    ).rejects.toMatchObject({ code: "alreadyVoided" });
  });

  it("edits deliveries, returns deleted pickups to stock, and keeps alerts current", async () => {
    const buyer = await customer("Pickup");
    const alert = async () => {
      await syncSystemNotifications(db);
      return db.notification.findMany({
        where: {
          customerId: buyer,
          type: "DELIVERY_PENDING",
          isDismissed: false,
        },
      });
    };
    const { id } = await createDeliveryRecord(db, owner, context, {
      key: randomUUID(),
      customerId: buyer,
      businessDate: date,
      orderedWeight: "50",
    });
    expect((await alert())[0].message).toContain("50.000 TON");
    const pickup = await recordDeliveryPickup(db, owner, context, {
      key: randomUUID(),
      deliveryRecordId: id,
      businessDate: date,
      weight: "20",
    });
    const [current, ...extra] = await alert();
    expect(extra).toHaveLength(0);
    expect(current.message).toContain("30.000 TON");
    const change = { deliveryRecordId: id, businessDate: date };
    await expect(
      updateDeliveryRecord(db, owner, context, {
        ...change,
        orderedWeight: "19",
      }),
    ).rejects.toMatchObject({ code: "belowPickups" });
    await updateDeliveryRecord(db, owner, context, {
      ...change,
      orderedWeight: "20",
    });
    expect(
      await db.deliveryRecord.findUniqueOrThrow({ where: { id } }),
    ).toMatchObject({ isComplete: true });
    await deleteDeliveryPickup(db, owner, context, pickup.id);
    const reopened = await db.deliveryRecord.findUniqueOrThrow({
      where: { id },
    });
    expect(reopened.isComplete).toBe(false);
    expect(reopened.deliveredWeight.toFixed(3)).toBe("0.000");
    await deleteDeliveryRecord(db, owner, context, id);
    expect(await db.deliveryRecord.findUnique({ where: { id } })).toBeNull();
    expect(await alert()).toHaveLength(0);
  });
});
