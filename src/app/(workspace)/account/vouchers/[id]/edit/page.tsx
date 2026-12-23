import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { can } from "@/domain/permissions";
import { account as t } from "@/i18n/messages/account-en";
import {
  readAccountFormCatalog,
  readEditableVoucher,
} from "@/server/account/workspace";
import { requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import { readDocumentDisplayPreferences } from "@/server/settings/company";
import { VoucherControls } from "../../../voucher-controls";
import { PaymentForm } from "../../../payment-form";

export const metadata = { title: t.editVoucher };

export default async function EditVoucherPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await requireActor();
  if (!can(actor.roleCode, "account.void")) notFound();
  const { id } = await params;
  const database = getDatabase();
  const voucher = await readEditableVoucher(database, actor, id);
  if (!voucher)
    return (
      <div className="max-w-2xl">
        <header className="page-heading">
          <h1>{t.editVoucher}</h1>
          <p>{t.notEditable}</p>
        </header>
        <Button asChild>
          <Link href="/account#account-transactions">{t.backToAccount}</Link>
        </Button>
      </div>
    );
  const [catalog, preferences] = await Promise.all([
    readAccountFormCatalog(database, actor),
    readDocumentDisplayPreferences(database),
  ]);
  const receiving = voucher.direction === "IN";
  return (
    <div className="max-w-2xl">
      <header className="page-heading">
        <Link
          className="mb-3 inline-block text-sm font-semibold text-primary hover:underline"
          href="/account#account-transactions"
        >
          {t.backToAccount}
        </Link>
        <h1>
          {receiving ? t.editReceipt : t.editPayment} {voucher.voucherNo}
        </h1>
        <p>{t.editHelp}</p>
      </header>
      <section className="rounded-[var(--radius)] border border-border bg-card p-4 sm:p-5">
        <PaymentForm
          direction={voucher.direction}
          options={receiving ? catalog.receipt : catalog.payment}
          preferences={preferences}
          initialKey={randomUUID()}
          initialParty={voucher.partyId}
          initialAmount={voucher.amount}
          initialNotes={voucher.notes}
          editing={voucher}
          showHeading={false}
          managesBankAccounts={can(actor.roleCode, "settings.manage")}
        />
      </section>
      <div className="mt-6 border-t border-border pt-4">
        <VoucherControls
          id={voucher.id}
          keyValue={randomUUID()}
          kind="void"
          status={voucher.status}
          date={voucher.date}
          today={catalog.receipt.businessDate}
        />
      </div>
    </div>
  );
}
