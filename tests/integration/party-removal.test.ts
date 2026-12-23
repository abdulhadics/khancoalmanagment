import { randomBytes, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { PermissionDenied } from "../../src/domain/permissions";
import type { RoleCode } from "../../src/generated/prisma/client";
import {
  createPayment,
  replacePayment,
} from "../../src/server/account/payments";
import {
  readOrderPayments,
  readTradePayments,
} from "../../src/server/account/trade-payments";
import { hashPassword } from "../../src/server/auth/password";
import type { SessionActor } from "../../src/server/auth/session";
import {
  createCustomer,
  listCustomers,
  readCustomer,
  readCustomerFilters,
} from "../../src/server/customers";
import { makePrisma } from "../../src/server/db/connect";
import {
  createDeliveryRecord,
  recordDeliveryPickup,
} from "../../src/server/deliveries/mutations";
import {
  parsePartyLedgerFilters,
  readPartyLedger,
} from "../../src/server/details/party-ledger";
import { createOrders } from "../../src/server/orders/create";
import { deleteRecord } from "../../src/server/parties/delete";
import {
  getSupplier,
  listSuppliers,
  mutateSupplier,
} from "../../src/server/parties/suppliers";
import { PeriodLockedError } from "../../src/server/repositories/periods";
import {
  readPartySummaryReport,
  parsePartySummaryFilters,
} from "../../src/server/reporting/party-summary";
import { readSalesPartyCatalogs } from "../../src/server/reporting/sales-party-options";

const db = makePrisma(process.env.INTEGRATION_DATABASE_URL!);
const context = { requestId: randomUUID() };
const tag = randomBytes(4).toString("hex");
const date = "2026-01-15";
let owner: SessionActor;
let accountant: SessionActor;
let bankId: string;

async function actorFor(roleCode: RoleCode, passwordHash: string) {
  const username = `removal-${randomUUID()}`;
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
        name: `Removal cash ${tag}`,
        nameKey: `removal cash ${tag}`,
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

const pay = (
  direction: "IN" | "OUT",
  partyId: string,
  amount: string,
  notes?: string,
) =>
  createPayment(db, owner, context, {
    key: randomUUID(),
    businessDate: date,
    direction,
    partyId,
    method: "CASH",
    bankId,
    amount,
    notes,
    confirmAdvance: true,
  });

describe("deleting a party with its entries", () => {
  it("accepts the phone numbers and amounts people really type", async () => {
    const { id } = await createCustomer(db, owner, context, {
      requestKey: randomUUID(),
      name: `Shabir ${tag}`,
      phone: "0",
      creditLimit: "1,00,000",
    });
    expect(await readCustomer(db, owner, id)).toMatchObject({
      phone: null,
      creditLimit: "100000.00",
    });
  });

  it("removes the customer everywhere and leaves the books balanced", async () => {
    const { id: buyer } = await createCustomer(db, owner, context, {
      requestKey: randomUUID(),
      name: `Gone ${tag}`,
      openingAmount: "500",
      openingDate: date,
    });
    const other = await customer("Stays");
    const source = await supplier("Shared");
    await dispatch(buyer, source, "RMV-1");
    await dispatch(other, source, "RMV-2");
    await pay("IN", buyer, "700");
    const { id: recordId } = await createDeliveryRecord(db, owner, context, {
      key: randomUUID(),
      customerId: buyer,
      businessDate: date,
      orderedWeight: "1,000",
    });
    await recordDeliveryPickup(db, owner, context, {
      key: randomUUID(),
      deliveryRecordId: recordId,
      businessDate: date,
      weight: "2",
      vehicleNo: "RMV-3",
    });

    await expect(
      deleteRecord(db, owner, context, "customer", buyer),
    ).rejects.toMatchObject({
      code: "inUse",
      entries: { orders: 1, vouchers: 1, deliveries: 1 },
    });
    await expect(
      deleteRecord(db, accountant, context, "customer", buyer, {
        withEntries: true,
      }),
    ).rejects.toBeInstanceOf(PermissionDenied);
    await deleteRecord(db, owner, context, "customer", buyer, {
      withEntries: true,
    });

    expect(await readCustomer(db, owner, buyer)).toBeNull();
    for (const status of ["all", "active", "inactive"]) {
      const list = await listCustomers(
        db,
        owner,
        readCustomerFilters({ q: `gone ${tag}`, status }),
      );
      expect(list.matchedCount).toBe(0);
    }
    const [customers] = await readSalesPartyCatalogs(db, owner, {});
    expect(customers.options.map(({ id }) => id)).not.toContain(buyer);
    const report = await readPartySummaryReport(
      db,
      "customer",
      parsePartySummaryFilters({ q: `gone ${tag}` }),
    );
    expect(report.matchedCount).toBe(0);
    expect((await ledger("customer", buyer))?.summary.closingBalance).toBe(
      "0.00",
    );
    expect(
      (await ledger("supplier", source.supplierId))?.summary,
    ).toMatchObject({ closingBalance: "1110.00" });
    expect((await ledger("customer", other))?.summary.closingBalance).toBe(
      "2220.00",
    );
    expect(
      await db.deliveryRecord.count({ where: { customerId: buyer } }),
    ).toBe(0);
    await expect(
      deleteRecord(db, owner, context, "customer", buyer, {
        withEntries: true,
      }),
    ).rejects.toMatchObject({ code: "missing" });
    // The same name can be used again.
    await customer("Gone");
  });

  it("removes a supplier, and changes nothing while a month is locked", async () => {
    const buyer = await customer("Survivor");
    const source = await supplier("Leaving");
    await dispatch(buyer, source, "RMV-4");
    await pay("OUT", source.supplierId, "300");
    const month = new Date("2026-01-01T00:00:00Z");
    const lock = (isMonthLocked: boolean) =>
      db.periodLock.upsert({
        where: { month },
        create: { month, isMonthLocked, updatedById: owner.userId },
        update: { isMonthLocked, updatedById: owner.userId },
      });
    await lock(true);
    try {
      await expect(
        deleteRecord(db, owner, context, "supplier", source.supplierId, {
          withEntries: true,
        }),
      ).rejects.toBeInstanceOf(PeriodLockedError);
      expect(await getSupplier(db, owner, source.supplierId)).not.toBeNull();
    } finally {
      await lock(false);
    }
    await deleteRecord(db, owner, context, "supplier", source.supplierId, {
      withEntries: true,
    });
    expect(await getSupplier(db, owner, source.supplierId)).toBeNull();
    expect(
      (await listSuppliers(db, owner, { search: `leaving ${tag}` })).total,
    ).toBe(0);
    expect((await ledger("customer", buyer))?.summary.closingBalance).toBe(
      "0.00",
    );
  });
});

describe("correcting vouchers", () => {
  it("replaces a payment and keeps only the corrected amount", async () => {
    const source = await supplier("Paid");
    const { paymentId } = await pay("OUT", source.supplierId, "900");
    const corrected = {
      key: randomUUID(),
      businessDate: date,
      direction: "OUT",
      partyId: source.supplierId,
      method: "CASH",
      bankId,
      amount: "90",
      notes: "Payment for ORD-2026-0001",
      confirmAdvance: true,
    } as const;
    await expect(
      replacePayment(db, accountant, context, paymentId, corrected),
    ).rejects.toBeInstanceOf(PermissionDenied);
    const result = await replacePayment(
      db,
      owner,
      context,
      paymentId,
      corrected,
    );
    expect(result.paymentId).not.toBe(paymentId);
    // Sending the same form twice records it once.
    expect(
      await replacePayment(db, owner, context, paymentId, corrected),
    ).toEqual(result);
    expect(
      (await db.payment.findUniqueOrThrow({ where: { id: paymentId } })).status,
    ).toBe("VOIDED");
    expect(
      (await ledger("supplier", source.supplierId))?.summary.closingBalance,
    ).toBe("-90.00");

    expect(
      await readTradePayments(db, owner, "buy", {
        period: {},
        partyId: source.supplierId,
      }),
    ).toMatchObject({ cash: "90.00", bank: "0.00", count: 1 });
    const partyId = source.supplierId;
    const found = await readOrderPayments(db, owner, "buy", [
      { orderNo: "ORD-2026-0001", partyId },
      { orderNo: "ORD-2026-000", partyId },
    ]);
    expect(found.get("ORD-2026-0001")).toEqual([
      { method: "CASH", amount: "90.00" },
    ]);
    expect(found.has("ORD-2026-000")).toBe(false);
  });
});
