import { RowActions, RowLink } from "@/components/workspace/row-actions";
import { MoreFilters } from "@/components/workspace/more-filters";
import { FilterHint } from "@/components/workspace/filter-hint";
import {
  SalesSelection,
  SalesExportLink,
  SelectSalesOrder,
  SelectAllSalesOrders,
} from "@/app/(workspace)/details/sales/bulk-void-form";
import { ListPager } from "@/components/workspace/list-pager";
import { FileDown, Printer, Search } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import {
  ReportDateFields,
  ReportMonthFields,
} from "@/components/workspace/report-period-fields";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import { can } from "@/domain/permissions";
import { ledgerMessages as common } from "@/i18n/messages/ledger-en";
import { partyReports as t } from "@/i18n/messages/party-reports-en";
import { requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import {
  ledgerPageSizes,
  type LedgerParty,
} from "@/server/details/party-ledger";
import {
  parsePartySummaryFilters,
  readPartySummaryReport,
  type PartySummaryFilters,
  type PartySummaryMetrics,
  type PartySummaryRow,
} from "@/server/reporting/party-summary";
import { ReportPeriodError } from "@/server/reporting/period";

type Query = Record<string, string | string[] | undefined>;
type Report = Awaited<ReturnType<typeof readPartySummaryReport>>;
const field =
  "min-h-10 min-w-0 rounded-lg border border-border bg-card px-3 text-sm";
const numberCell = "px-3 py-3 text-end whitespace-nowrap tabular-nums";
const periodKeys = ["year", "month", "from", "to"] as const;

function reportUrl(
  path: string,
  filters: PartySummaryFilters,
  extra: { partyId?: string; page?: number; format?: "pdf" | "csv" } = {},
) {
  const query = new URLSearchParams();
  for (const key of periodKeys) if (filters[key]) query.set(key, filters[key]);
  if (extra.partyId) {
    query.set("partyId", extra.partyId);
  } else {
    if (filters.outstanding) query.set("outstanding", "1");
    else if (path === "/reports/receivables" || path === "/reports/payables")
      query.set("outstanding", "0");
    if (filters.q) query.set("q", filters.q);
    if (extra.format) query.set("format", extra.format);
    else {
      query.set("page", String(extra.page ?? filters.page));
      query.set("pageSize", String(filters.pageSize));
    }
  }
  return `${path}?${query}`;
}

function SummaryFilters({
  path,
  filters,
  credit,
}: {
  credit: boolean;
  path: string;
  filters: PartySummaryFilters;
}) {
  return (
    <form
      action={path}
      className="grid gap-4 rounded-[var(--radius)] border border-border bg-card p-4 sm:p-5"
    >
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 2xl:grid-cols-[minmax(12rem,1.5fr)_repeat(4,minmax(0,1fr))_7rem]">
        <div className="col-span-2 grid min-w-0 gap-1.5 2xl:col-span-1">
          <label
            htmlFor="report-party-search"
            className="text-sm font-semibold"
          >
            {t.search}
          </label>
          <div className="relative">
            <Search
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 start-3 -translate-y-1/2 text-muted-foreground"
            />
            <input
              id="report-party-search"
              name="q"
              type="search"
              defaultValue={filters.q}
              maxLength={120}
              placeholder={t.searchPlaceholder}
              className={`${field} w-full ps-9 placeholder:text-muted-foreground`}
            />
          </div>
        </div>
        <ReportDateFields prefix="report-party" fields={filters} />
        <MoreFilters open={Boolean(filters.year || filters.month)}>
          <ReportMonthFields prefix="report-party" fields={filters} />
          <div className="grid min-w-0 gap-1.5">
            <label
              htmlFor="report-party-page-size"
              className="text-sm font-semibold"
            >
              {common.pageSize}
            </label>
            <select
              id="report-party-page-size"
              name="pageSize"
              defaultValue={filters.pageSize}
              className={field}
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
        {credit && (
          <div className="flex items-center gap-2 text-sm">
            <label htmlFor="report-balance">Balance</label>
            <select
              id="report-balance"
              name="outstanding"
              defaultValue={filters.outstanding ? "1" : "0"}
              className={field}
            >
              <option value="1">Outstanding only</option>
              <option value="0">All balances</option>
            </select>
          </div>
        )}
        <Button type="submit">{common.apply}</Button>
        <Button variant="ghost" asChild>
          <Link href={path}>{common.reset}</Link>
        </Button>
        <FilterHint />
      </div>
    </form>
  );
}

function PartySummaryCards({
  kind,
  report,
}: {
  kind: LedgerParty;
  report: Report;
}) {
  const { totals, preferences } = report;
  const labels = t[kind];
  const money = (value: string) => formatCurrency(value, preferences);
  const items: Array<{ label: string; value: string }> = [
    { label: common.open, value: money(totals.openingBalance) },
    { label: labels.billed, value: money(totals.billed) },
    { label: labels.settled, value: money(totals.settled) },
    { label: labels.due, value: money(totals.pending) },
  ];
  if (totals.advance !== "0.00")
    items.push({ label: common.advance, value: money(totals.advance) });
  return (
    <dl
      className={`grid gap-3 sm:grid-cols-2 ${items.length === 5 ? "2xl:grid-cols-5" : "2xl:grid-cols-4"}`}
    >
      {items.map(({ label, value }) => (
        <div
          key={label}
          className="@container min-w-0 rounded-[var(--radius)] border border-border bg-card p-4"
        >
          <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
          <dd
            className={`mt-2 font-semibold tracking-tight whitespace-nowrap tabular-nums ${value.length > 23 ? "text-[min(4.4cqi,1.12rem)]" : "text-[min(6.3cqi,1.3rem)]"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function SummaryMetrics({
  values,
  preferences,
}: {
  values: PartySummaryMetrics;
  preferences: Report["preferences"];
}) {
  const amount = (value: string) => formatCurrency(value, preferences);
  return (
    <>
      <td className={numberCell}>
        {formatDecimal(BigInt(values.trucks), 0, preferences.numberFormat)}
      </td>
      <td className={numberCell}>
        {formatDecimal(values.weight, 3, preferences.numberFormat)}
      </td>
      <td className={numberCell}>{amount(values.openingBalance)}</td>
      <td className={numberCell}>{amount(values.billed)}</td>
      <td className={numberCell}>{amount(values.settled)}</td>
      <td className={numberCell}>{amount(values.adjustments)}</td>
      <td className={`${numberCell} font-semibold`}>
        {amount(values.closingBalance)}
      </td>
    </>
  );
}

function ReportRowActions({
  row,
  kind,
  filters,
  ledger,
  pay,
}: {
  row: PartySummaryRow;
  kind: LedgerParty;
  filters: PartySummaryFilters;
  ledger: boolean;
  pay: boolean;
}) {
  const customer = kind === "customer";
  return (
    <RowActions>
      <RowLink
        kind="view"
        href={reportUrl(
          ledger ? `/details/${kind}s` : `/reports/${kind}`,
          filters,
          { partyId: row.id },
        )}
      />
      {pay && row.isActive && (
        <RowLink
          kind={customer ? "receive" : "pay"}
          href={`/account?${customer ? "receive" : "pay"}=${row.id}#${customer ? "customer-receipt" : "supplier-payment"}`}
        />
      )}
    </RowActions>
  );
}

function SummaryTable({
  selectable,
  kind,
  report,
  ledger,
  pay,
}: {
  selectable: boolean;
  kind: LedgerParty;
  report: Report;
  ledger: boolean;
  pay: boolean;
}) {
  const labels = t[kind];
  const headers = [
    labels.entity,
    t.trucks,
    common.weight(common.units[report.preferences.weightUnit]),
    common.open,
    labels.billed,
    labels.settled,
    common.adjustments,
    common.close,
    common.actions,
  ];
  return (
    <div
      role="region"
      aria-label={labels.title}
      tabIndex={0}
      className="overflow-x-auto pin-actions rounded-[var(--radius)] border border-border bg-card"
    >
      <table className="w-full min-w-[57rem] text-start text-sm">
        <caption className="sr-only">{labels.title}</caption>
        <thead className="border-b border-border bg-muted/55 text-muted-foreground">
          <tr>
            {selectable && (
              <th scope="col" className="px-3">
                <SelectAllSalesOrders />
              </th>
            )}
            {headers.map((header, index) => (
              <th
                key={header}
                scope="col"
                className={`px-3 py-3 font-semibold whitespace-nowrap ${index > 0 && index < headers.length - 1 ? "text-end" : "text-start"}`}
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {report.rows.map((row) => (
            <tr key={row.id} className="align-top hover:bg-muted/30">
              {selectable && (
                <td className="px-3">
                  <SelectSalesOrder
                    value={row.id}
                    label={`Select ${row.name}`}
                  />
                </td>
              )}
              <th scope="row" className="min-w-45 px-3 py-3 text-start">
                <p className="[overflow-wrap:anywhere] font-semibold">
                  {row.name}
                </p>
                <p className="mt-1 text-xs font-normal text-muted-foreground">
                  {row.code}
                  {!row.isActive && ` · ${common.accountInactive}`}
                </p>
              </th>
              <SummaryMetrics values={row} preferences={report.preferences} />
              <td className="px-3 py-3">
                <ReportRowActions
                  row={row}
                  kind={kind}
                  filters={report.filters}
                  ledger={ledger}
                  pay={pay}
                />
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-border bg-muted/55 font-semibold">
          <tr>
            {selectable && <td />}
            <th scope="row" className="px-3 py-3 text-start">
              {t.total}
            </th>
            <SummaryMetrics
              values={report.totals}
              preferences={report.preferences}
            />
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export async function PartySummaryView({
  kind,
  query,
  credit = false,
}: {
  credit?: boolean;
  kind: LedgerParty;
  query: Query;
}) {
  const actor = await requireActor();
  if (!can(actor.roleCode, "reports.view")) notFound();
  const reportPath = `/reports/${kind}s`;
  const path = credit
    ? kind === "customer"
      ? "/reports/receivables"
      : "/reports/payables"
    : reportPath;
  if (credit && query.outstanding === undefined)
    query = { ...query, outstanding: "1" };
  const labels = t[kind];
  const title = credit
    ? kind === "customer"
      ? "Receivables"
      : "Payables"
    : labels.title;
  let invalidPeriod = false;
  let filters: PartySummaryFilters;
  try {
    filters = parsePartySummaryFilters(query);
  } catch (error) {
    if (!(error instanceof ReportPeriodError)) throw error;
    invalidPeriod = true;
    filters = parsePartySummaryFilters({
      ...query,
      year: undefined,
      month: undefined,
      from: undefined,
      to: undefined,
    });
  }

  const report = invalidPeriod
    ? null
    : await getDatabase().$transaction(
        (tx) => readPartySummaryReport(tx, kind, filters),
        { isolationLevel: "RepeatableRead" },
      );
  const exportsAllowed = can(actor.roleCode, "reports.export");

  return (
    <SalesSelection
      key={JSON.stringify([
        report?.filters,
        report?.page,
        report?.rows.map((row) => row.id),
      ])}
      choices={report?.rows.map((row) => row.id) ?? []}
    >
      <header className="page-heading flex flex-wrap items-end justify-between gap-3">
        <h1>{title}</h1>
        {report && exportsAllowed && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <SalesExportLink
                print={labels.title}
                href={reportUrl(`${reportPath}/export`, filters, {
                  format: "pdf",
                })}
              >
                <Printer size={16} aria-hidden="true" />
                {common.pdf}
              </SalesExportLink>
            </Button>
            <Button asChild variant="outline">
              <SalesExportLink
                href={reportUrl(`${reportPath}/export`, filters, {
                  format: "csv",
                })}
              >
                <FileDown size={16} aria-hidden="true" />
                {common.csv}
              </SalesExportLink>
            </Button>
          </div>
        )}
      </header>
      <div className="grid gap-4">
        <SummaryFilters credit={credit} path={path} filters={filters} />
        {report ? (
          <>
            <PartySummaryCards kind={kind} report={report} />
            {report.rows.length > 0 ? (
              <SummaryTable
                selectable={can(actor.roleCode, "reports.export")}
                kind={kind}
                report={report}
                ledger={can(actor.roleCode, "details.view")}
                pay={can(actor.roleCode, "account.manage")}
              />
            ) : (
              <p className="rounded-[var(--radius)] border border-border bg-card p-5 text-muted-foreground">
                {t.noResults}
              </p>
            )}
            <ListPager
              path={path}
              page={report.page}
              pages={report.lastPage}
              filters={Object.fromEntries(
                new URL(reportUrl(path, filters), "http://localhost")
                  .searchParams,
              )}
            />
          </>
        ) : (
          <p
            role="alert"
            className="rounded-lg border border-negative/25 bg-negative/5 p-4 text-sm text-negative"
          >
            {common.invalidPeriod}
          </p>
        )}
      </div>
    </SalesSelection>
  );
}
