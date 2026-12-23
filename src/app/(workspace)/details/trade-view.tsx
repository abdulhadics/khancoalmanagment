import {
  RowActions,
  RowLink,
  RowPreview,
} from "@/components/workspace/row-actions";
import { FilterHint } from "@/components/workspace/filter-hint";
import { MoreFilters } from "@/components/workspace/more-filters";
import { Decimal } from "decimal.js";
import { FileDown, Plus, Printer, Truck } from "lucide-react";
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
import { account } from "@/i18n/messages/account-en";
import { tradeDetails as t } from "@/i18n/messages/trade-details-en";
import {
  readOrderPayments,
  readTradePayments,
} from "@/server/account/trade-payments";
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
const cell = "px-2.5 py-2.5 align-middle";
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

function TradePayments({
  side,
  payments,
  money,
  dateFormat,
  mayEdit,
}: {
  side: TradeSide;
  payments: Awaited<ReturnType<typeof readTradePayments>>;
  money: (value: string) => string;
  dateFormat: Parameters<typeof formatDocumentDate>[1];
  mayEdit: boolean;
}) {
  const text = t[side];
  const heading = `${side}-money`;
  return (
    <section
      aria-labelledby={heading}
      className="mt-6 overflow-hidden rounded-[var(--radius)] border border-border bg-card"
    >
      <div className="flex flex-wrap items-end justify-between gap-3 p-4">
        <div>
          <h2 id={heading} className="text-lg font-semibold">
            {text.money}
          </h2>
          <p className="text-sm text-muted-foreground">{text.moneyHelp}</p>
        </div>
        <Button asChild variant="outline" size="sm">
          <Link
            href={`/account?direction=${side === "buy" ? "OUT" : "IN"}#account-transactions`}
          >
            {t.allMoney}
          </Link>
        </Button>
      </div>
      {payments.rows.length ? (
        <>
          <div
            className="overflow-x-auto pin-actions border-t border-border"
            role="region"
            aria-label={text.money}
            tabIndex={0}
          >
            <table className="w-full text-sm">
              <thead className="border-b border-border bg-muted/65 text-muted-foreground">
                <tr>
                  {[
                    `${account.voucher} / ${account.date}`,
                    side === "buy" ? account.supplier : account.customer,
                    account.method,
                    account.notes,
                  ].map((label) => (
                    <th
                      key={label}
                      scope="col"
                      className={`${cell} text-start font-semibold whitespace-nowrap`}
                    >
                      {label}
                    </th>
                  ))}
                  <th scope="col" className={`${numberCell} font-semibold`}>
                    {account.amount}
                  </th>
                  <th
                    scope="col"
                    className={`${cell} text-start font-semibold`}
                  >
                    {account.actions}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.rows.map((row) => (
                  <tr key={row.id}>
                    <th
                      scope="row"
                      className={`${cell} text-start font-semibold whitespace-nowrap`}
                    >
                      {row.voucherNo}
                      <span className="block font-normal text-muted-foreground">
                        {formatDocumentDate(
                          parseBusinessDate(row.businessDate),
                          dateFormat,
                        )}
                      </span>
                    </th>
                    <td className={cell}>{row.party}</td>
                    <td className={cell}>
                      {account.methods[row.method]}
                      <span className="block text-muted-foreground">
                        {[
                          row.method === "CASH" ? null : row.bankName,
                          row.referenceNo,
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </span>
                    </td>
                    <td className={cell}>{row.notes ?? t.none}</td>
                    <td className={`${numberCell} font-medium`}>
                      {money(row.amount)}
                    </td>
                    <td className={cell}>
                      <RowActions>
                        <RowPreview
                          href={`/account/vouchers/${row.id}`}
                          title={`${account.voucherTitle} ${row.voucherNo}`}
                        />
                        {mayEdit && (
                          <RowLink
                            kind="edit"
                            href={`/account/vouchers/${row.id}/edit`}
                          />
                        )}
                      </RowActions>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {payments.count > payments.rows.length && (
            <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
              {t.recent(payments.rows.length, payments.count)}
            </p>
          )}
        </>
      ) : (
        <p className="border-t border-border p-4 text-sm text-muted-foreground">
          {text.noMoney}
        </p>
      )}
    </section>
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
  const partyId = side === "buy" ? filters.supplierId : filters.customerId;
  const [catalogs, prefs, payments, orderPayments] = await Promise.all([
    readSalesPartyCatalogs(database, actor, filters),
    readDocumentDisplayPreferences(database),
    readTradePayments(database, actor, side, {
      period: filters.period,
      partyId,
    }),
    readOrderPayments(
      database,
      actor,
      side,
      (data?.rows ?? []).map((row) => ({
        orderNo: row.orderNo,
        partyId: side === "buy" ? row.supplierId : row.customerId,
      })),
    ),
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
        ...(filters.q
          ? []
          : [
              { label: text.cash, value: money(payments.cash) },
              { label: text.bank, value: money(payments.bank) },
            ]),
      ]
    : [];

  return (
    <>
      <header className="page-heading flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>{text.title}</h1>
          <p>{text.description}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild size="sm">
            <Link href="/orders">
              <Plus size={16} aria-hidden />
              {text.add}
            </Link>
          </Button>
          {mayExport && data && data.total > 0 && (
            <>
              <Button asChild variant="outline" size="sm">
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
            </>
          )}
        </div>
      </header>
      <ViewTabs side={side} />
      {data && (
        <dl className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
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
            <MoreFilters open={Boolean(value("month") || value("year"))}>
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
            </MoreFilters>
            <div className="flex flex-wrap gap-2 sm:col-span-2 xl:col-span-4">
              <Button type="submit">{common.filter}</Button>
              <Button variant="ghost" asChild>
                <Link href={path}>{common.clear}</Link>
              </Button>
              <FilterHint />
            </div>
          </form>
        </div>
        <div className="border-t border-border">
          {data && data.rows.length > 0 ? (
            <div
              className="overflow-x-auto pin-actions focus-visible:outline-2 focus-visible:outline-ring"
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
                      common.columns[party],
                      ...(buying ? [common.columns.mine] : []),
                      `${common.columns.vehicleNo} / ${t.bilty}`,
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
                      `${common.columns[amount]} / ${text.paid}`,
                    ].map((label) => (
                      <th
                        key={label}
                        scope="col"
                        className={`${cell} text-end font-semibold`}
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
                      <td
                        className={`${cell} min-w-32 [overflow-wrap:anywhere]`}
                      >
                        {row[party]}
                      </td>
                      {buying && (
                        <td className={`${cell} min-w-24`}>
                          {row.mine}
                          <span className="block text-muted-foreground">
                            {row.mineName}
                          </span>
                        </td>
                      )}
                      <td className={`${cell} whitespace-nowrap`}>
                        {row.vehicleNo}
                        {row.biltyNo && (
                          <span className="block text-muted-foreground">
                            {row.biltyNo}
                          </span>
                        )}
                      </td>
                      <td className={numberCell}>{quantity(row.weight)}</td>
                      <td className={numberCell}>{money(row[rate])}</td>
                      <td className={`${numberCell} font-medium`}>
                        {money(row[amount])}
                        {orderPayments.get(row.orderNo)?.map((entry, index) => (
                          <p
                            key={index}
                            className="text-xs font-semibold text-positive"
                          >
                            {entry.method === "CASH"
                              ? account.methods.CASH
                              : entry.method === "ADJUSTMENT"
                                ? account.methods.ADJUSTMENT
                                : t.bankShort}{" "}
                            {money(entry.amount)}
                          </p>
                        )) ?? (
                          <span className="block text-xs text-muted-foreground">
                            {t.onAccount}
                          </span>
                        )}
                      </td>
                      <td className={cell}>
                        <RowActions>
                          <RowPreview
                            title={`${partyDispatchSlips[party].title} ${row.orderNo}`}
                            href={`/orders/${row.id}/slip?party=${party}`}
                          />
                          <RowLink
                            kind="edit"
                            href={`/orders/${row.id}/edit`}
                          />
                          {!orderPayments.has(row.orderNo) && (
                            <RowLink
                              kind={buying ? "pay" : "receive"}
                              href={`/account?${buying ? "pay" : "receive"}=${buying ? row.supplierId : row.customerId}&order=${encodeURIComponent(row.orderNo)}&amount=${row[amount]}#${buying ? "supplier-payment" : "customer-receipt"}`}
                            />
                          )}
                          {mayDelete && (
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
                      colSpan={buying ? 4 : 3}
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
      {!filters.q && (
        <TradePayments
          side={side}
          payments={payments}
          money={money}
          dateFormat={prefs.dateFormat}
          mayEdit={can(actor.roleCode, "account.void")}
        />
      )}
    </>
  );
}
