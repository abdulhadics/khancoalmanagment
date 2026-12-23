import { tradeDetails } from "@/i18n/messages/trade-details-en";
import { TradeDetailsView, type TradeQuery } from "../trade-view";

export const metadata = { title: tradeDetails.sell.title };

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<TradeQuery>;
}) {
  return <TradeDetailsView side="sell" query={await searchParams} />;
}
