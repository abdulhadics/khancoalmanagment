import {
  RowActions,
  RowLink,
  RowPreview,
} from "@/components/workspace/row-actions";
import { MoreFilters } from "@/components/workspace/more-filters";
import { FilterHint } from "@/components/workspace/filter-hint";
import { ListPager } from "@/components/workspace/list-pager";
import { randomUUID } from "node:crypto";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  FileDown,
  Printer,
  Truck,
} from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { SalesPartyFilter } from "@/components/workspace/sales-party-filter";
import { parseBusinessDate } from "@/domain/business-date";
import { formatDocumentDate } from "@/domain/document-format";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import { can } from "@/domain/permissions";
import { salesDetailsMessages as t } from "@/i18n/messages/sales-details-en";
import { requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import {
  parseSalesFilters,
  readSalesDetailsPage,
  salesFilterParameters,
  SalesFiltersError,
  salesPageSizes,
  type SalesFilters,
  type SalesSortColumn,
} from "@/server/reporting/sales-details";
import { ReportPeriodError } from "@/server/reporting/period";
import { readSalesPartyCatalogs } from "@/server/reporting/sales-party-options";
import { readDocumentDisplayPreferences } from "@/server/settings/company";
import { voidSalesOrders } from "./actions";
import {
  SalesBulkVoidForm,
  SalesSelection,
  SalesExportLink,
  SelectAllSalesOrders,
  SelectSalesOrder,
} from "./bulk-void-form";

type Query = Record<string, string | string[] | undefined>;
type Data = Awaited<ReturnType<typeof readSalesDetailsPage>>;

export const metadata = { title: t.title };

const control =
  "h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const cell = "px-3 py-2.5 align-middle";
const numberCell = `${cell} text-end whitespace-nowrap tabular-nums`;
const numericColumns = new Set<SalesSortColumn>([
  "purchaseRate",
  "buyAmount",
  "sellRate",
  "sellAmount",
  "profit",
]);

function FilterField({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

function SalesFiltersForm({
  filters,
  options,
  rejected,
}: {
  filters: SalesFilters;
  options: Awaited<ReturnType<typeof readSalesPartyCatalogs>>;
  rejected?: Query;
}) {
  const [customers, suppliers] = options;
  const displayed = { ...filters, ...rejected };
  const value = (field: keyof SalesFilters) =>
    typeof displayed[field] === "string" ? displayed[field] : undefined;
  return (
    <form
      action="/details/sales"
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      <input type="hidden" name="sort" value={filters.sort} />
      <input type="hidden" name="direction" value={filters.direction} />
      <FilterField label={t.from}>
        <input
          className={control}
          name="from"
          type="date"
          defaultValue={value("from")}
        />
      </FilterField>
      <FilterField label={t.to}>
        <input
          className={control}
          name="to"
          type="date"
          defaultValue={value("to")}
        />
      </FilterField>
      <SalesPartyFilter
        kind="customer"
        catalog={customers}
        className={control}
      />
      <SalesPartyFilter
        kind="supplier"
        catalog={suppliers}
        className={control}
      />
      <FilterField label={t.search}>
        <input
          className={control}
          name="q"
          type="search"
          maxLength={120}
          defaultValue={value("q")}
          placeholder={t.searchPlaceholder}
        />
      </FilterField>
      <MoreFilters open={Boolean(value("month") || value("year"))}>
        <FilterField label={t.month}>
          <select
            className={control}
            name="month"
            defaultValue={value("month") ?? ""}
          >
            <option value="">{t.allMonths}</option>
            {t.months.map((month, index) => (
              <option key={month} value={index + 1}>
                {month}
              </option>
            ))}
          </select>
        </FilterField>
        <FilterField label={t.year}>
          <input
            className={control}
            name="year"
            type="number"
            inputMode="numeric"
            min="1000"
            max="9999"
            defaultValue={value("year")}
            placeholder={t.allYears}
          />
        </FilterField>
        <FilterField label={t.pageSize}>
          <select
            name="pageSize"
            className={control}
            defaultValue={filters.pageSize}
          >
            {salesPageSizes.map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
        </FilterField>
      </MoreFilters>
      <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
        <Button type="submit">{t.filter}</Button>
        <Button variant="ghost" asChild>
          <Link href="/details/sales">{t.clear}</Link>
        </Button>
        <FilterHint />
      </div>
    </form>
  );
}

function stat(label: string, value: string, emphasis = false) {
  return (
    <div
      key={label}
      className="@container min-w-0 border border-border p-3 sm:p-4"
    >
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd
        className={`mt-2 whitespace-nowrap tabular-nums font-semibold ${emphasis ? "text-positive" : ""}`}
        style={{ fontSize: `min(1.4rem, ${145 / value.length}cqi)` }}
      >
        {value}
      </dd>
    </div>
  );
}

function detailsHref(
  filters: SalesFilters,
  changes: Readonly<Record<string, string>>,
) {
  const params = salesFilterParameters(filters);
  for (const [name, value] of Object.entries(changes)) params.set(name, value);
  return `/details/sales?${params}`;
}

const sortGroups = [
  ["orderNo", "businessDate"],
  ["customer", "supplier", "mine"],
  ["vehicleNo", "weight"],
  ["buyAmount", "purchaseRate"],
  ["sellAmount", "sellRate"],
  ["profit"],
] as const satisfies readonly (readonly SalesSortColumn[])[];

function SortHeading({
  columns,
  filters,
}: {
  columns: { column: SalesSortColumn; label: string }[];
  filters: SalesFilters;
}) {
  const asc = filters.direction === "asc";
  const current = columns.some(({ column }) => column === filters.sort);
  const numeric = numericColumns.has(columns[0].column);
  return (
    <th
      scope="col"
      aria-sort={current ? (asc ? "ascending" : "descending") : undefined}
      className={`${cell} font-semibold whitespace-nowrap ${numeric ? "text-end" : "text-start"}`}
    >
      {columns.map(({ column, label }) => {
        const active = column === filters.sort;
        const Icon = active ? (asc ? ArrowUp : ArrowDown) : ArrowUpDown;
        return (
          <span key={column} className="block">
            <Link
              className="inline-flex items-center gap-1.5 rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
              href={detailsHref(filters, {
                sort: column,
                direction: active && asc ? "desc" : "asc",
              })}
              prefetch={false}
            >
              {label}
              <Icon size={12} aria-hidden />
            </Link>
          </span>
        );
      })}
    </th>
  );
}

function SalesTable({
  data,
  allowVoid,
  canSelect,
  prefs,
}: {
  data: Data;
  allowVoid: boolean;
  canSelect: boolean;
  prefs: Awaited<ReturnType<typeof readDocumentDisplayPreferences>>;
}) {
  const money = (value: string) => formatCurrency(value, prefs);
  const weight = (value: string) => formatDecimal(value, 3, prefs.numberFormat);
  return (
    <div
      className="overflow-x-auto pin-actions focus-visible:outline-2 focus-visible:outline-ring"
      aria-label={t.title}
      role="region"
      tabIndex={0}
    >
      <table className="w-full text-sm">
        <caption className="sr-only">{t.title}</caption>
        <thead className="border-b border-border bg-muted/65 text-muted-foreground">
          <tr>
            {canSelect && (
              <th scope="col" className={cell}>
                <SelectAllSalesOrders />
              </th>
            )}
            {sortGroups.map((columns) => (
              <SortHeading
                key={columns[0]}
                filters={data.filters}
                columns={columns.map((column) => ({
                  column,
                  label:
                    column === "weight"
                      ? `${t.columns.weight} (${t.units[prefs.weightUnit]})`
                      : t.columns[column],
                }))}
              />
            ))}
            <th scope="col" className={`${cell} text-start font-semibold`}>
              {t.actions}
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {data.rows.map((row) => (
            <tr key={row.id} className="hover:bg-muted/35">
              {canSelect && (
                <td className={cell}>
                  <SelectSalesOrder
                    value={`${row.id}:${row.revisionNo}`}
                    label={t.select(row.orderNo)}
                  />
                </td>
              )}
              <th
                scope="row"
                className={`${cell} text-start font-semibold whitespace-nowrap`}
              >
                {row.orderNo}
                <time
                  dateTime={row.businessDate}
                  className="block font-normal text-muted-foreground"
                >
                  {formatDocumentDate(
                    parseBusinessDate(row.businessDate),
                    prefs.dateFormat,
                  )}
                </time>
              </th>
              <td className={`${cell} min-w-24 [overflow-wrap:anywhere]`}>
                {row.customer}
                <span className="block text-muted-foreground">
                  {row.supplier} · {row.mine}
                </span>
              </td>
              <td className={`${cell} whitespace-nowrap`}>
                {row.vehicleNo}
                <span className="block text-muted-foreground tabular-nums">
                  {weight(row.weight)}
                </span>
              </td>
              <td className={numberCell}>
                {money(row.buyAmount)}
                <span className="block text-muted-foreground">
                  {money(row.purchaseRate)}
                </span>
              </td>
              <td className={numberCell}>
                {money(row.sellAmount)}
                <span className="block text-muted-foreground">
                  {money(row.sellRate)}
                </span>
              </td>
              <td
                className={`${numberCell} font-medium ${row.profit.startsWith("-") ? "text-destructive" : "text-positive"}`}
              >
                {money(row.profit)}
              </td>
              <td className={cell}>
                <RowActions>
                  <RowPreview
                    href={`/orders/${row.id}/slip`}
                    title={`${t.slip} ${row.orderNo}`}
                  />
                  <RowLink kind="edit" href={`/orders/${row.id}/edit`} />
                  <RowLink
                    kind="copy"
                    href={`/orders?date=${row.businessDate}&duplicate=${row.id}`}
                  />
                  {allowVoid && (
                    <RowLink
                      kind="delete"
                      href={`/orders/${row.id}/edit?void=1`}
                    />
                  )}
                </RowActions>
              </td>
            </tr>
          ))}
        </tbody>
        <tfoot className="border-t border-border bg-muted/65 font-semibold">
          <tr>
            <th
              scope="row"
              colSpan={canSelect ? 3 : 2}
              className={`${cell} text-start`}
            >
              {t.totals}
            </th>
            <td className={cell}>{weight(data.totals.weight)}</td>
            <td className={numberCell}>{money(data.totals.purchases)}</td>
            <td className={numberCell}>{money(data.totals.sales)}</td>
            <td className={numberCell}>{money(data.totals.profit)}</td>
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default async function SalesDetailsPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const actor = await requireActor();
  if (!can(actor.roleCode, "details.view")) notFound();
  const allowVoid = can(actor.roleCode, "orders.void");
  const database = getDatabase();
  const query = await searchParams;
  let data: Data;
  try {
    data = await readSalesDetailsPage(database, actor, query);
  } catch (error) {
    if (!(
      error instanceof SalesFiltersError || error instanceof ReportPeriodError
    ))
      throw error;
    const options = await readSalesPartyCatalogs(database, actor, query);
    return (
      <>
        <header className="page-heading">
          <h1>{t.title}</h1>
          <p>{t.description}</p>
        </header>
        <section className="grid gap-3 rounded-[var(--radius)] border border-border bg-card p-4">
          <p role="alert" className="text-sm text-destructive">
            {t.invalidFilters}
          </p>
          <SalesFiltersForm
            filters={parseSalesFilters()}
            options={options}
            rejected={query}
          />
        </section>
      </>
    );
  }
  const [options, prefs] = await Promise.all([
    readSalesPartyCatalogs(database, actor, data.filters),
    readDocumentDisplayPreferences(database),
  ]);
  const money = (value: string) => formatCurrency(value, prefs);
  const quantity = (value: number) =>
    formatDecimal(BigInt(value), 0, prefs.numberFormat);
  const weight = `${formatDecimal(data.totals.weight, 3, prefs.numberFormat)} ${t.units[prefs.weightUnit]}`;
  const exportQuery = salesFilterParameters(data.filters);
  const returnQuery = new URLSearchParams(exportQuery);
  returnQuery.set("page", String(data.page));
  const voided = Number(query.voided);
  const bulkRequestKey = randomUUID();
  const table = (
    <SalesTable
      data={data}
      allowVoid={allowVoid}
      canSelect={allowVoid || can(actor.roleCode, "reports.export")}
      prefs={prefs}
    />
  );

  return (
    <SalesSelection
      key={bulkRequestKey}
      choices={data.rows.map((row) => `${row.id}:${row.revisionNo}`)}
    >
      <header className="page-heading flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>{t.title}</h1>
          <p>{t.description}</p>
        </div>
        {can(actor.roleCode, "reports.export") && data.total > 0 && (
          <div className="flex gap-2">
            <Button asChild variant="outline" size="sm">
              <SalesExportLink
                href={`/details/sales/export?format=csv&${exportQuery}`}
              >
                <FileDown size={16} aria-hidden />
                {t.exportCsv}
              </SalesExportLink>
            </Button>
            <Button asChild variant="outline" size="sm">
              <SalesExportLink
                print={t.title}
                href={`/details/sales/export?format=pdf&${exportQuery}`}
              >
                <Printer size={16} aria-hidden />
                {t.exportPdf}
              </SalesExportLink>
            </Button>
          </div>
        )}
      </header>
      <dl className="mb-4 grid grid-cols-2 overflow-hidden rounded-[var(--radius)] border border-border bg-card sm:grid-cols-3 2xl:grid-cols-6">
        {stat(t.orders, quantity(data.total))}
        {stat(t.trucks, quantity(data.totals.trucks))}
        {stat(t.columns.weight, weight)}
        {stat(t.sales, money(data.totals.sales))}
        {stat(t.purchases, money(data.totals.purchases))}
        {stat(
          t.columns.profit,
          money(data.totals.profit),
          !data.totals.profit.startsWith("-"),
        )}
      </dl>
      <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-card">
        <div className="grid gap-3 p-4">
          {Number.isSafeInteger(voided) && voided > 0 && (
            <p role="status" className="text-sm text-positive">
              {t.voided(voided)}
            </p>
          )}
          <SalesFiltersForm filters={data.filters} options={options} />
        </div>
        <div className="border-t border-border">
          {data.rows.length > 0 ? (
            allowVoid ? (
              <SalesBulkVoidForm
                key={bulkRequestKey}
                requestKey={bulkRequestKey}
                action={voidSalesOrders.bind(null, returnQuery.toString())}
              >
                {table}
              </SalesBulkVoidForm>
            ) : (
              table
            )
          ) : (
            <section className="grid justify-items-center gap-2 px-4 py-12 text-center">
              <Truck size={26} className="text-muted-foreground" aria-hidden />
              <h2 className="font-semibold">{t.noOrders}</h2>
              <p className="text-sm text-muted-foreground">{t.noOrdersHelp}</p>
            </section>
          )}
        </div>
        {data.total > 0 && (
          <ListPager
            path="/details/sales"
            page={data.page}
            pages={data.pages}
            filters={Object.fromEntries(exportQuery)}
          />
        )}
      </div>
    </SalesSelection>
  );
}
