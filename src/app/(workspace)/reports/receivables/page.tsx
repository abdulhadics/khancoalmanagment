import { PartySummaryView } from "../party-summary-view";

export default async function CreditPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PartySummaryView kind="customer" query={await searchParams} credit />;
}
