import { account } from "@/i18n/messages/account-en";
import {
  RowActions,
  RowLink,
  RowPreview,
} from "@/components/workspace/row-actions";
import { MoreFilters } from "@/components/workspace/more-filters";
import { FilterHint } from "@/components/workspace/filter-hint";
import { partyDispatchSlips } from "@/i18n/messages/dispatch-print-en";
import { ListPager } from "@/components/workspace/list-pager";
import {
  SalesSelection,
  SalesExportLink,
  SelectSalesOrder,
  SelectAllSalesOrders,
} from "./sales/bulk-void-form";
import { FileDown, Printer, Search } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  ReportDateFields,
  ReportMonthFields,
} from "@/components/workspace/report-period-fields";
import { parseBusinessDate } from "@/domain/business-date";
import { formatDocumentDate } from "@/domain/document-format";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import { can } from "@/domain/permissions";
import { ledgerMessages as t } from "@/i18n/messages/ledger-en";
import { partyReports } from "@/i18n/messages/party-reports-en";
import { requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import {
  ledgerPageSizes,
  parsePartyLedgerFilters,
  readLedgerPartyChoices,
  readPartyLedger,
  type LedgerParty,
  type LedgerPartyIdentity,
  type LedgerTab,
  type PartyLedgerFilters,
} from "@/server/details/party-ledger";
import { ReportPeriodError } from "@/server/reporting/period";
import { parseSinglePartyReportFilters } from "@/server/reporting/party-summary";

type Query = Record<string, string | string[] | undefined>;
type Ledger = NonNullable<Awaited<ReturnType<typeof readPartyLedger>>>;
const fieldClass =
  "min-h-10 min-w-0 rounded-lg border border-border bg-card px-3 text-sm";
const numberCell = "px-3 py-3 text-end whitespace-nowrap tabular-nums";
const keys = [
  "partyId",
  "year",
  "month",
  "from",
  "to",
  "q",
  "tab",
  "sort",
  "page",
  "pageSize",
] as const;

function ledgerUrl(
  path: string,
  filters: PartyLedgerFilters,
  override: Partial<PartyLedgerFilters> & { format?: string } = {},
) {
  const effective = { ...filters, ...override };
  const query = new URLSearchParams();
  for (const key of keys) {
    const value = effective[key];
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  if (override.format) {
    query.delete("page");
    query.delete("pageSize");
    query.set("format", override.format);
  }
  return `${path}?${query}`;
}

function FilterBar({
  path,
  kind,
  filters,
  parties,
}: {
  path: string;
  kind: LedgerParty;
  filters: PartyLedgerFilters;
  parties: LedgerPartyIdentity[];
}) {
  const labels = t.parties[kind];
  return (
    <form
      action={path}
      className="grid gap-4 rounded-[var(--radius)] border border-border bg-card p-4 sm:p-5"
    >
      <input type="hidden" name="tab" value={filters.tab} />
      <div className="grid gap-3 md:grid-cols-2">
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="ledger-party" className="text-sm font-semibold">
            {labels.label}
          </label>
          <select
            id="ledger-party"
            name="partyId"
            defaultValue={filters.partyId ?? ""}
            className={fieldClass}
          >
            <option value="">{labels.placeholder}</option>
            {parties.map((party) => (
              <option key={party.id} value={party.id}>
                {party.name} · {party.code}
                {!party.isActive && ` (${t.accountInactive})`}
              </option>
            ))}
          </select>
        </div>
        <div className="grid min-w-0 gap-1.5">
          <label htmlFor="ledger-search" className="text-sm font-semibold">
            {t.search}
          </label>
          <div className="relative">
            <Search
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="ledger-search"
              type="search"
              name="q"
              defaultValue={filters.q}
              maxLength={120}
              placeholder={t.searchPlaceholder}
              className={`${fieldClass} w-full ps-9 placeholder:text-muted-foreground`}
            />
          </div>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-[repeat(4,minmax(0,1fr))_minmax(9rem,1.4fr)_6rem]">
        <ReportDateFields prefix="ledger" fields={filters} />
        <MoreFilters open={Boolean(filters.year || filters.month)}>
          <ReportMonthFields prefix="ledger" fields={filters} />
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="ledger-sort" className="text-sm font-semibold">
              {t.sort}
            </label>
            <select
              id="ledger-sort"
              name="sort"
              defaultValue={filters.sort}
              className={fieldClass}
            >
              {Object.entries(t.sorts).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div className="grid min-w-0 gap-1.5">
            <label htmlFor="ledger-page-size" className="text-sm font-semibold">
              {t.pageSize}
            </label>
            <select
              id="ledger-page-size"
              name="pageSize"
              defaultValue={filters.pageSize}
              className={fieldClass}
            >
              {ledgerPageSizes.map((size) => (
                <option key={size} value={size}>
                  {size}
                </option>
              ))}
            </select>
          </div>
        </MoreFilters>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit">{t.apply}</Button>
        <Button asChild variant="ghost">
          <Link
            href={
              filters.partyId
                ? `${path}?partyId=${encodeURIComponent(filters.partyId)}`
                : path
            }
          >
            {t.reset}
          </Link>
        </Button>
        <FilterHint />
      </div>
    </form>
  );
}

function LedgerSummary({
  ledger,
  kind,
  report,
}: {
  ledger: Ledger;
  kind: LedgerParty;
  report: boolean;
}) {
  const { summary, preferences } = ledger;
  const labels = t.parties[kind];
  const money = (amount: string) => formatCurrency(amount, preferences);
  const rows = [
    {
      label: t.weight(t.units[preferences.weightUnit]),
      value: formatDecimal(summary.weight, 3, preferences.numberFormat),
    },
    { label: labels.billed, value: money(summary.billed) },
    { label: labels.settled, value: money(summary.settled) },
    { label: labels.due, value: money(summary.pending) },
    {
      label: t.entryCount,
      value: formatDecimal(
        BigInt(summary.entryCount),
        0,
        preferences.numberFormat,
      ),
    },
  ];
  const balances: Array<{ label: string; value: string }> = [
    { label: t.open, value: money(summary.openingBalance) },
    { label: t.movement, value: money(summary.activity) },
  ];
  if (!report)
    balances.push({ label: t.close, value: money(summary.closingBalance) });
  if (summary.adjustments !== "0.00")
    balances.push({ label: t.adjustments, value: money(summary.adjustments) });
  if (summary.advance !== "0.00")
    balances.push({ label: t.advance, value: money(summary.advance) });

  return (
    <div className="grid gap-3">
      {report && (
        <div className="@container min-w-0 rounded-[var(--radius)] bg-[var(--sidebar)] px-5 py-4 text-[var(--sidebar-foreground)]">
          <p className="text-sm font-semibold">{partyReports[kind].due}</p>
          <p className="mt-1 font-semibold tracking-tight whitespace-nowrap tabular-nums text-[min(6cqi,1.6rem)]">
            {money(summary.pending)}
          </p>
        </div>
      )}
      <dl className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-5">
        {rows.map(({ label, value }) => (
          <div
            key={label}
            className="@container min-w-0 rounded-[var(--radius)] border border-border bg-card p-4"
          >
            <dt className="text-sm font-medium text-muted-foreground">
              {label}
            </dt>
            <dd
              className={`mt-2 font-semibold tracking-tight whitespace-nowrap tabular-nums ${value.length > 23 ? "text-[min(4.4cqi,1.12rem)]" : "text-[min(6.3cqi,1.3rem)]"}`}
            >
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <dl className="grid gap-3 rounded-[var(--radius)] bg-muted/65 p-4 sm:grid-cols-2 xl:grid-cols-4">
        {balances.map(({ label, value }) => (
          <div key={label} className="min-w-0">
            <dt className="text-xs font-medium text-muted-foreground">
              {label}
            </dt>
            <dd className="mt-1 text-sm font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function LedgerTable({
  selectable,
  ledger,
  kind,
  showActions,
  showDispatchSlip,
  edits,
}: {
  selectable: boolean;
  ledger: Ledger;
  kind: LedgerParty;
  showActions: boolean;
  showDispatchSlip: boolean;
  edits: { orders: boolean; deletes: boolean };
}) {
  const { rows, preferences } = ledger;
  const labels = t.parties[kind];
  const money = (value: string) => formatCurrency(value, preferences);
  const unit = t.units[preferences.weightUnit];
  const headers = [
    `${t.date} / ${t.reference}`,
    `${t.vehicleBank} / ${t.mineReference}`,
    `${t.weight(unit)} / ${t.rate(unit)}`,
    labels.debit,
    labels.credit,
    t.balance,
    ...(showActions ? [t.actions] : []),
  ];
  return (
    <div
      role="region"
      aria-label={labels.title}
      tabIndex={0}
      className="overflow-x-auto pin-actions rounded-[var(--radius)] border border-border bg-card"
    >
      <table className="w-full text-start text-sm">
        <caption className="sr-only">{labels.title}</caption>
        <thead className="border-b border-border bg-muted/55 text-muted-foreground">
          <tr>
            {selectable && (
              <th scope="col" className="px-3">
                <SelectAllSalesOrders />
              </th>
            )}
            {headers.map((label, index) => (
              <th
                key={label}
                scope="col"
                className={`px-3 py-3 font-semibold ${index >= 2 && index <= 5 ? "text-end" : "text-start"}`}
              >
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row) => (
            <tr key={row.id} className="align-top hover:bg-muted/30">
              {selectable && (
                <td className="px-3">
                  <SelectSalesOrder
                    value={row.id}
                    label={`Select ${row.refNo ?? row.businessDate}`}
                  />
                </td>
              )}
              <th
                scope="row"
                className="px-3 py-3 text-start font-semibold whitespace-nowrap"
              >
                {row.refNo ?? t.emptyCell}
                <time
                  dateTime={row.businessDate}
                  className="block font-normal text-muted-foreground"
                >
                  {formatDocumentDate(
                    parseBusinessDate(row.businessDate),
                    preferences.dateFormat,
                  )}
                </time>
                <span className="block font-normal">
                  {row.paymentMethod === "ADJUSTMENT"
                    ? t.activity.CUSTOMER_ADJUSTMENT
                    : t.activity[row.kind]}
                </span>
                {row.paymentMethod && row.paymentMethod !== "ADJUSTMENT" && (
                  <span className="block font-normal text-muted-foreground">
                    {account.methods[row.paymentMethod]}
                  </span>
                )}
                {row.isReversal && (
                  <p className="text-xs text-warning">{t.reversal}</p>
                )}
              </th>
              <td className="px-3 py-3">
                {row.vehicleOrBank ?? t.emptyCell}
                {row.mineOrReference && (
                  <span className="block text-muted-foreground">
                    {row.mineOrReference}
                  </span>
                )}
              </td>
              <td className={numberCell}>
                {row.weight === null
                  ? t.emptyCell
                  : formatDecimal(row.weight, 3, preferences.numberFormat)}
                {row.rate !== null && (
                  <span className="block text-muted-foreground">
                    {money(row.rate)}
                  </span>
                )}
              </td>
              <td className={numberCell}>{money(row.debit)}</td>
              <td className={numberCell}>{money(row.credit)}</td>
              <td className={`${numberCell} font-semibold`}>
                {money(row.balance)}
              </td>
              {showActions && (
                <td className="px-3 py-3">
                  <RowActions>
                    {showDispatchSlip && row.canPrintOrder && row.orderId && (
                      <RowPreview
                        href={`/orders/${row.orderId}/slip?party=${kind}`}
                        title={`${partyDispatchSlips[kind].title} ${row.refNo ?? ""}`}
                      />
                    )}
                    {row.paymentId && (
                      <RowPreview
                        href={`/account/vouchers/${row.paymentId}`}
                        title={`${t.voucher} ${row.refNo ?? ""}`}
                      />
                    )}
                    {!row.isReversal && row.canPrintOrder && row.orderId && (
                      <>
                        {edits.orders && (
                          <RowLink
                            kind="edit"
                            href={`/orders/${row.orderId}/edit`}
                          />
                        )}
                        {edits.deletes && (
                          <RowLink
                            kind="delete"
                            href={`/orders/${row.orderId}/edit?void=1`}
                          />
                        )}
                      </>
                    )}
                    {!row.isReversal && row.paymentId && edits.deletes && (
                      <RowLink
                        kind="edit"
                        href={`/account/vouchers/${row.paymentId}/edit`}
                      />
                    )}
                  </RowActions>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export async function PartyLedgerView({
  kind,
  query,
  mode = "details",
}: {
  kind: LedgerParty;
  query: Query;
  mode?: "details" | "report";
}) {
  const actor = await requireActor();
  const report = mode === "report";
  if (!can(actor.roleCode, report ? "reports.view" : "details.view"))
    notFound();
  const path = report ? `/reports/${kind}` : `/details/${kind}s`;
  const labels = t.parties[kind];
  const parseFilters = report
    ? parseSinglePartyReportFilters
    : parsePartyLedgerFilters;
  let filters: PartyLedgerFilters;
  let invalidPeriod = false;
  try {
    filters = parseFilters(query);
  } catch (error) {
    if (!(error instanceof ReportPeriodError)) throw error;
    invalidPeriod = true;
    filters = parseFilters({
      ...query,
      year: undefined,
      month: undefined,
      from: undefined,
      to: undefined,
    });
  }

  const { ledger, parties } = await getDatabase().$transaction(
    async (tx) => {
      const [ledger, parties] = await Promise.all([
        invalidPeriod ? null : readPartyLedger(tx, kind, filters),
        readLedgerPartyChoices(tx, kind),
      ]);
      return { ledger, parties };
    },
    { isolationLevel: "RepeatableRead" },
  );
  const exportsAllowed = can(actor.roleCode, "reports.export");
  const tabs = Object.entries(t.tabs) as [LedgerTab, string][];

  return (
    <SalesSelection
      key={JSON.stringify([path, filters, ledger?.page])}
      choices={ledger?.rows.map((row) => row.id) ?? []}
    >
      <header className="page-heading flex flex-wrap items-end justify-between gap-3">
        <h1>{report ? partyReports[kind].single : labels.title}</h1>
        {ledger && exportsAllowed && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <SalesExportLink
                print={t.parties[kind].title}
                href={ledgerUrl(`${path}/export`, filters, { format: "pdf" })}
              >
                <Printer size={16} aria-hidden="true" />
                {t.pdf}
              </SalesExportLink>
            </Button>
            <Button asChild variant="outline">
              <SalesExportLink
                href={ledgerUrl(`${path}/export`, filters, { format: "csv" })}
              >
                <FileDown size={16} aria-hidden="true" />
                {t.csv}
              </SalesExportLink>
            </Button>
          </div>
        )}
      </header>
      <div className="grid gap-4">
        <FilterBar
          path={path}
          kind={kind}
          filters={filters}
          parties={parties}
        />
        {invalidPeriod ? (
          <p
            role="alert"
            className="rounded-lg border border-negative/25 bg-negative/5 p-4 text-sm text-negative"
          >
            {t.invalidPeriod}
          </p>
        ) : !ledger ? (
          <p className="rounded-[var(--radius)] border border-border bg-card p-5 text-muted-foreground">
            {filters.partyId ? t.notFound : t.selectPrompt}
          </p>
        ) : (
          <>
            <LedgerSummary ledger={ledger} kind={kind} report={report} />
            <nav aria-label={t.activityTabs} className="flex flex-wrap gap-2">
              {tabs.map(([tab, label]) => (
                <Button
                  asChild
                  key={tab}
                  variant={tab === filters.tab ? "default" : "outline"}
                >
                  <Link
                    aria-current={tab === filters.tab ? "page" : undefined}
                    href={ledgerUrl(path, filters, { tab, page: 1 })}
                  >
                    {label}
                  </Link>
                </Button>
              ))}
            </nav>
            {ledger.rows.length > 0 ? (
              <LedgerTable
                selectable={report && exportsAllowed}
                ledger={ledger}
                kind={kind}
                showActions={can(actor.roleCode, "details.view")}
                showDispatchSlip={!report}
                edits={{
                  orders: !report && can(actor.roleCode, "orders.post"),
                  deletes: !report && can(actor.roleCode, "orders.void"),
                }}
              />
            ) : (
              <p className="rounded-[var(--radius)] border border-border bg-card p-5 text-muted-foreground">
                {t.noEntries}
              </p>
            )}
            <ListPager
              path={path}
              page={ledger.page}
              pages={ledger.lastPage}
              filters={Object.fromEntries(
                new URL(ledgerUrl(path, filters), "http://localhost")
                  .searchParams,
              )}
            />
          </>
        )}
      </div>
    </SalesSelection>
  );
}
