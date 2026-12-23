import { RowActions, RowLink } from "@/components/workspace/row-actions";
import { ConfirmDelete } from "@/components/workspace/confirm-delete";
import { FilterHint } from "@/components/workspace/filter-hint";
import { ListPager } from "@/components/workspace/list-pager";
import { PageSizeSelect } from "@/components/workspace/page-size-select";
import { Decimal } from "decimal.js";
import { Plus, Search } from "lucide-react";
import Link from "next/link";
import { PartyActions } from "@/components/workspace/party-actions";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { formatCurrency, formatDecimal } from "@/domain/number-display";
import { can } from "@/domain/permissions";
import { customersMessages as t } from "@/i18n/messages/customers-en";
import { requireActor } from "@/server/auth/request-context";
import {
  listCustomers,
  readCustomerFilters,
  type CustomerFilters,
} from "@/server/customers";
import { getDatabase } from "@/server/db/client";
import { filterText } from "@/i18n/messages/filters-en";
import { deleteCustomerAction } from "../delete-actions";

type FinancialList = Extract<
  Awaited<ReturnType<typeof listCustomers>>,
  { mode: "financial" }
>;

function FilterBar({
  filters,
  financial,
}: {
  filters: CustomerFilters;
  financial: boolean;
}) {
  return (
    <form
      action="/customers"
      className="flex flex-wrap items-end gap-3 rounded-[var(--radius)] border border-border bg-card p-4"
    >
      <div className="min-w-44 flex-1 space-y-1.5">
        <label
          htmlFor="customer-search"
          className="block text-sm font-semibold"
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
            id="customer-search"
            name="q"
            type="search"
            defaultValue={filters.q}
            placeholder={
              financial ? t.searchPlaceholder : t.directorySearchPlaceholder
            }
            maxLength={120}
            className="min-h-10 w-full rounded-lg border border-border bg-card ps-9 pe-3 text-sm placeholder:text-muted-foreground"
          />
        </div>
      </div>
      {financial && (
        <div className="space-y-1.5">
          <label
            htmlFor="customer-filter-status"
            className="block text-sm font-semibold"
          >
            {t.status}
          </label>
          <select
            id="customer-filter-status"
            name="status"
            defaultValue={filters.status}
            className="min-h-10 rounded-lg border border-border bg-card px-3 text-sm"
          >
            <option value="all">{t.all}</option>
            <option value="active">{t.active}</option>
            <option value="inactive">{t.inactive}</option>
          </select>
        </div>
      )}
      <Button type="submit" variant="outline">
        {t.apply}
      </Button>
      {(filters.q || (financial && filters.status !== "all")) && (
        <Button asChild variant="ghost">
          <Link href="/customers">{t.clear}</Link>
        </Button>
      )}
      <PageSizeSelect value={filters.pageSize ?? 10} />
      <FilterHint />
    </form>
  );
}

function Summary({ list }: { list: FinancialList }) {
  const { totals, activeCount, matchedCount, preferences } = list;
  const amount = (value: string) => formatCurrency(value, preferences);
  const metrics = [
    { label: t.activeCount, value: `${activeCount} / ${matchedCount}` },
    { label: t.sales, value: amount(totals.billed) },
    { label: t.received, value: amount(totals.settled) },
    { label: t.due, value: amount(totals.due) },
  ];

  return (
    <dl className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-4">
      {metrics.map(({ label, value }) => (
        <div
          key={label}
          className="@container min-w-0 rounded-[var(--radius)] border border-border bg-card px-4 py-4"
        >
          <dt className="text-sm font-medium text-muted-foreground">{label}</dt>
          <dd
            className={`mt-2 font-semibold tracking-tight whitespace-nowrap tabular-nums ${value.length > 23 ? "text-[min(4.5cqi,1.2rem)]" : "text-[min(6.3cqi,1.35rem)]"}`}
          >
            {value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

const metricHeader = "px-2.5 py-3 text-end font-semibold whitespace-nowrap";
const metricValue = "px-2.5 py-4 text-end whitespace-nowrap tabular-nums";

function FinancialRows({
  list,
  mayDelete,
}: {
  list: FinancialList;
  mayDelete: boolean;
}) {
  const { rows, preferences } = list;
  const amount = (value: string) => formatCurrency(value, preferences);
  const weight = t.weight(t.weightUnits[preferences.weightUnit]);

  return (
    <div
      role="region"
      aria-label={t.title}
      tabIndex={0}
      className="overflow-x-auto pin-actions rounded-[var(--radius)] border border-border bg-card"
    >
      <table className="w-full  text-start text-sm">
        <thead className="border-b border-border bg-muted/55 text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-3 text-start font-semibold">
              {filterText.number}
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-start font-semibold whitespace-nowrap"
            >
              {t.name}
            </th>
            <th
              scope="col"
              className="px-4 py-3 text-start font-semibold whitespace-nowrap"
            >
              {t.contact}
            </th>
            <th scope="col" className={metricHeader}>
              {t.trucks}
              <span className="block text-xs font-normal">{weight}</span>
            </th>
            <th scope="col" className={metricHeader}>
              {t.sales}
            </th>
            <th scope="col" className={metricHeader}>
              {t.received}
            </th>
            <th scope="col" className={metricHeader}>
              {t.balance}
            </th>
            <th scope="col" className="px-3 py-3">
              <span className="sr-only">{t.actions}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {rows.map((row, index) => {
            const value = new Decimal(row.activity.balance);
            const exceeds =
              row.creditLimit !== null && value.gt(row.creditLimit);
            return (
              <tr key={row.id} className="align-top hover:bg-muted/30">
                <td className="px-3 py-4 text-muted-foreground tabular-nums">
                  {(list.page - 1) * list.pageSize + index + 1}
                </td>
                <th scope="row" className="min-w-36 px-3 py-4 text-start">
                  <Link
                    href={`/details/customers?partyId=${row.id}`}
                    className="[overflow-wrap:anywhere] font-semibold text-primary hover:underline"
                  >
                    {row.name}
                  </Link>
                  <p className="mt-1 text-xs font-normal text-muted-foreground">
                    {row.code}
                    {row.industry && ` · ${row.industry}`}
                  </p>
                  {!row.isActive && (
                    <p className="mt-1 text-xs font-semibold text-warning">
                      {t.inactive}
                    </p>
                  )}
                </th>
                <td className="min-w-28 px-3 py-4">
                  {[row.contactPerson, row.phone, row.city]
                    .filter(Boolean)
                    .map((field, index) => (
                      <p
                        key={index}
                        className="[overflow-wrap:anywhere] leading-relaxed"
                      >
                        {field}
                      </p>
                    ))}
                </td>
                <td className={metricValue}>
                  {formatDecimal(
                    BigInt(row.activity.trucks),
                    0,
                    preferences.numberFormat,
                  )}
                  <p className="text-xs text-muted-foreground">
                    {formatDecimal(
                      row.activity.weight,
                      3,
                      preferences.numberFormat,
                    )}
                  </p>
                </td>
                <td className={metricValue}>{amount(row.activity.billed)}</td>
                <td className={metricValue}>{amount(row.activity.settled)}</td>
                <td
                  className={`${metricValue} font-semibold ${value.gt(0) ? "text-negative" : value.lt(0) ? "text-positive" : ""}`}
                >
                  {amount(row.activity.balance)}
                  {exceeds && (
                    <p className="mt-1 text-xs font-medium text-warning">
                      {t.overLimit}
                    </p>
                  )}
                </td>
                <td className="px-3 py-3">
                  <RowActions>
                    <PartyActions
                      kind="customer"
                      id={row.id}
                      active={row.isActive}
                    />
                    <RowLink kind="edit" href={`/customers/${row.id}`} />
                    {mayDelete && (
                      <ConfirmDelete
                        compact
                        kind="customer"
                        name={row.name}
                        action={deleteCustomerAction.bind(null, row.id)}
                      />
                    )}
                  </RowActions>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export default async function CustomersPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const actor = await requireActor();
  if (!can(actor.roleCode, "parties.view")) notFound();
  const filters = readCustomerFilters(await searchParams);
  const list = await listCustomers(getDatabase(), actor, filters);
  const financial = list.mode === "financial";

  return (
    <>
      <header className="page-heading flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1>{t.title}</h1>
          <p>{financial ? t.description : t.directoryDescription}</p>
        </div>
        {financial && (
          <Button asChild>
            <Link href="/customers/new">
              <Plus size={17} aria-hidden="true" />
              {t.add}
            </Link>
          </Button>
        )}
      </header>
      <div className="grid gap-4">
        {financial && <Summary list={list} />}
        <FilterBar filters={filters} financial={financial} />
        <p className="text-sm text-muted-foreground">
          {t.customersFound(list.matchedCount)}
        </p>
        {list.rows.length === 0 ? (
          <p className="rounded-[var(--radius)] border border-border bg-card px-5 py-8 text-muted-foreground">
            {financial && filters.status === "all" && !filters.q
              ? t.empty
              : t.noResults}
          </p>
        ) : list.mode === "financial" ? (
          <FinancialRows
            list={list}
            mayDelete={can(actor.roleCode, "parties.delete")}
          />
        ) : (
          <ul className="divide-y divide-border rounded-[var(--radius)] border border-border bg-card">
            {list.rows.map((row) => (
              <li
                key={row.id}
                className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-4 py-3"
              >
                <span className="[overflow-wrap:anywhere] font-semibold">
                  {row.name}
                </span>
                <span className="text-sm text-muted-foreground">
                  {row.code}
                </span>
              </li>
            ))}
          </ul>
        )}
        <ListPager
          path="/customers"
          page={list.page}
          pages={list.lastPage}
          filters={{
            q: filters.q,
            status: filters.status,
            pageSize: String(list.pageSize),
          }}
        />
      </div>
    </>
  );
}
