import { Decimal } from "decimal.js";
import { FileDown, Printer, Truck } from "lucide-react";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ListPager } from "@/components/workspace/list-pager";
import { PreviewLink } from "@/components/workspace/preview-link";
import { SalesPartyFilter } from "@/components/workspace/sales-party-filter";
import { parseBusinessDate } from "@/domain/business-date";
import { formatDocumentDate } from "@/domain/document-format";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import { can } from "@/domain/permissions";
import { partyDispatchSlips } from "@/i18n/messages/dispatch-print-en";
import { salesDetailsMessages as common } from "@/i18n/messages/sales-details-en";
import { tradeDetails as t } from "@/i18n/messages/trade-details-en";
import { requireActor } from "@/server/auth/request-context";
import { getDatabase } from "@/server/db/client";
import { ReportPeriodError } from "@/server/reporting/period";
import {
  parseSalesFilters,
  readSalesDetailsPage,
  salesFilterParameters,
  SalesFiltersError,
  salesPageSizes,
} from "@/server/reporting/sales-details";
import { readSalesPartyCatalogs } from "@/server/reporting/sales-party-options";
import { readDocumentDisplayPreferences } from "@/server/settings/company";

export type TradeSide = "sell" | "buy";
export type TradeQuery = Record<string, string | string[] | undefined>;

const control =
  "h-10 min-w-0 rounded-md border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";
const cell = "px-3 py-2.5 align-middle";
const numberCell = `${cell} text-end whitespace-nowrap tabular-nums`;

const sides = {
  sell: {
    party: "customer",
    rate: "sellRate",
    amount: "sellAmount",
    total: "sales",
  },
  buy: {
    party: "supplier",
    rate: "purchaseRate",
    amount: "buyAmount",
    total: "purchases",
  },
} as const;

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid min-w-0 gap-1.5 text-sm font-medium">
      {label}
      {children}
    </label>
  );
}

function ViewTabs({ side }: { side: TradeSide }) {
  const views = [
    { href: "/details/sell", label: t.sell.title, current: side === "sell" },
    { href: "/details/buy", label: t.buy.title, current: side === "buy" },
    { href: "/details/sales", label: t.all, current: false },
  ];
  return (
    <nav aria-label={t.views} className="mb-4 flex flex-wrap gap-2">
      {views.map(({ href, label, current }) => (
        <Button
          key={href}
          asChild
          size="sm"
          variant={current ? "default" : "outline"}
        >
          <Link href={href} aria-current={current ? "page" : undefined}>
            {label}
          </Link>
        </Button>
      ))}
    </nav>
  );
}

export async function TradeDetailsView({
  side,
  query,
}: {
  side: TradeSide;
  query: TradeQuery;
}) {
  const actor = await requireActor();
  if (!can(actor.roleCode, "details.view")) notFound();
  const database = getDatabase();
  const text = t[side];
  const { party, rate, amount, total } = sides[side];
  const path = `/details/${side}`;

  let data: Awaited<ReturnType<typeof readSalesDetailsPage>> | null = null;
  try {
    data = await readSalesDetailsPage(database, actor, query);
  } catch (error) {
    if (!(
      error instanceof SalesFiltersError || error instanceof ReportPeriodError
    ))
      throw error;
  }
  const filters = data?.filters ?? parseSalesFilters();
  const [catalogs, prefs] = await Promise.all([
    readSalesPartyCatalogs(database, actor, filters),
    readDocumentDisplayPreferences(database),
  ]);
  const money = (value: string) => formatCurrency(value, prefs);
  const quantity = (value: string) =>
    formatDecimal(value, 3, prefs.numberFormat);
  const unit = common.units[prefs.weightUnit];
  const exportQuery = salesFilterParameters(filters);
  const value = (name: keyof typeof filters) => {
    const input = data ? filters[name] : query[name];
    return typeof input === "string" ? input : undefined;
  };
  const buying = side === "buy";
  const mayExport = can(actor.roleCode, "reports.export");
  const mayDelete = can(actor.roleCode, "orders.void");

  const cards = data
    ? [
        { label: common.trucks, value: String(data.totals.trucks) },
        {
          label: common.columns.weight,
          value: `${quantity(data.totals.weight)} ${unit}`,
        },
        {
          label: `${t.average} / ${unit}`,
          value: new Decimal(data.totals.weight).isZero()
            ? t.none
            : money(
                new Decimal(data.totals[total])
                  .div(data.totals.weight)
                  .toFixed(2),
              ),
        },
        { label: text.amount, value: money(data.totals[total]) },
      ]
    : [];

  return (
    <>
      <header className="page-heading flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>{text.title}</h1>
          <p>{text.description}</p>
        </div>
        {mayExport && data && data.total > 0 && (
          <div className="flex gap-2">
            <Button asChild size="sm">
              <PreviewLink
                title={text.title}
                href={`${path}/export?format=pdf&${exportQuery}`}
              >
                <Printer size={16} aria-hidden />
                {t.preview}
              </PreviewLink>
            </Button>
            <Button asChild variant="outline" size="sm">
              <a href={`${path}/export?format=csv&${exportQuery}`}>
                <FileDown size={16} aria-hidden />
                {common.exportCsv}
              </a>
            </Button>
          </div>
        )}
      </header>
      <ViewTabs side={side} />
      {data && (
        <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((card) => (
            <div
              key={card.label}
              className="min-w-0 rounded-[var(--radius)] border border-border bg-card p-4"
            >
              <dt className="text-sm text-muted-foreground">{card.label}</dt>
              <dd className="mt-1 text-lg font-semibold tabular-nums [overflow-wrap:anywhere]">
                {card.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="overflow-hidden rounded-[var(--radius)] border border-border bg-card">
        <div className="grid gap-3 p-4">
          {!data && (
            <p role="alert" className="text-sm text-destructive">
              {common.invalidFilters}
            </p>
          )}
          <form
            action={path}
            className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
          >
            <SalesPartyFilter
              kind={party}
              catalog={catalogs[buying ? 1 : 0]}
              className={control}
            />
            <Field label={common.from}>
              <input
                className={control}
                name="from"
                type="date"
                defaultValue={value("from")}
              />
            </Field>
            <Field label={common.to}>
              <input
                className={control}
                name="to"
                type="date"
                defaultValue={value("to")}
              />
            </Field>
            <Field label={common.month}>
              <select
                className={control}
                name="month"
                defaultValue={value("month") ?? ""}
              >
                <option value="">{common.allMonths}</option>
                {common.months.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
            </Field>
            <Field label={common.year}>
              <input
                className={control}
                name="year"
                type="number"
                inputMode="numeric"
                min="1000"
                max="9999"
                defaultValue={value("year")}
                placeholder={common.allYears}
              />
            </Field>
            <Field label={common.search}>
              <input
                className={control}
                name="q"
                type="search"
                maxLength={120}
                defaultValue={value("q")}
                placeholder={text.search}
              />
            </Field>
            <Field label={common.pageSize}>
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
            </Field>
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
              <Button type="submit">{common.filter}</Button>
              <Button variant="ghost" asChild>
                <Link href={path}>{common.clear}</Link>
              </Button>
            </div>
          </form>
        </div>
        <div className="border-t border-border">
          {data && data.rows.length > 0 ? (
            <div
              className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-ring"
              aria-label={text.title}
              role="region"
              tabIndex={0}
            >
              <table className="w-full text-sm">
                <caption className="sr-only">{text.title}</caption>
                <thead className="border-b border-border bg-muted/65 text-muted-foreground">
                  <tr>
                    {[
                      common.columns.orderNo,
                      common.columns.businessDate,
                      common.columns[party],
                      ...(buying ? [common.columns.mine] : []),
                      common.columns.vehicleNo,
                      t.bilty,
                    ].map((label) => (
                      <th
                        key={label}
                        scope="col"
                        className={`${cell} text-start font-semibold whitespace-nowrap`}
                      >
                        {label}
                      </th>
                    ))}
                    {[
                      `${common.columns.weight} (${unit})`,
                      common.columns[rate],
                      common.columns[amount],
                    ].map((label) => (
                      <th
                        key={label}
                        scope="col"
                        className={`${numberCell} font-semibold`}
                      >
                        {label}
                      </th>
                    ))}
                    <th
                      scope="col"
                      className={`${cell} text-start font-semibold`}
                    >
                      {common.actions}
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.rows.map((row) => (
                    <tr key={row.id} className="hover:bg-muted/35">
                      <th
                        scope="row"
                        className={`${cell} text-start font-semibold whitespace-nowrap`}
                      >
                        {row.orderNo}
                      </th>
                      <td className={`${cell} whitespace-nowrap`}>
                        <time dateTime={row.businessDate}>
                          {formatDocumentDate(
                            parseBusinessDate(row.businessDate),
                            prefs.dateFormat,
                          )}
                        </time>
                      </td>
                      <td
                        className={`${cell} min-w-32 [overflow-wrap:anywhere]`}
                      >
                        {row[party]}
                      </td>
                      {buying && <td className={cell}>{row.mine}</td>}
                      <td className={`${cell} whitespace-nowrap`}>
                        {row.vehicleNo}
                      </td>
                      <td className={cell}>{row.biltyNo ?? t.none}</td>
                      <td className={numberCell}>{quantity(row.weight)}</td>
                      <td className={numberCell}>{money(row[rate])}</td>
                      <td className={`${numberCell} font-medium`}>
                        {money(row[amount])}
                      </td>
                      <td className={cell}>
                        <div className="flex gap-x-3 whitespace-nowrap font-medium text-primary">
                          <PreviewLink
                            className="hover:underline"
                            title={`${partyDispatchSlips[party].title} ${row.orderNo}`}
                            href={`/orders/${row.id}/slip?party=${party}`}
                          >
                            {t.slip}
                          </PreviewLink>
                          <Link
                            className="hover:underline"
                            href={`/orders/${row.id}/edit`}
                            prefetch={false}
                          >
                            {common.edit}
                          </Link>
                          {mayDelete && (
                            <Link
                              className="text-destructive hover:underline"
                              href={`/orders/${row.id}/edit?void=1`}
                              prefetch={false}
                            >
                              {common.void}
                            </Link>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t border-border bg-muted/65 font-semibold">
                  <tr>
                    <th
                      scope="row"
                      colSpan={buying ? 6 : 5}
                      className={`${cell} text-start`}
                    >
                      {common.totals}
                    </th>
                    <td className={numberCell}>
                      {quantity(data.totals.weight)}
                    </td>
                    <td />
                    <td className={numberCell}>{money(data.totals[total])}</td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <section className="grid justify-items-center gap-2 px-4 py-12 text-center">
              <Truck size={26} className="text-muted-foreground" aria-hidden />
              <h2 className="font-semibold">{text.empty}</h2>
              <p className="text-sm text-muted-foreground">
                {common.noOrdersHelp}
              </p>
            </section>
          )}
        </div>
        {data && data.total > 0 && (
          <ListPager
            path={path}
            page={data.page}
            pages={data.pages}
            filters={Object.fromEntries(exportQuery)}
          />
        )}
      </div>
    </>
  );
}
