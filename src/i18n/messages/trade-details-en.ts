export const tradeDetails = {
  sell: {
    title: "Supply (Sell)",
    description:
      "Coal supplied to customers. Shows selling rates and amounts only.",
    amount: "Total supply (sell)",
    parties: "Customers",
    search: "Order, customer, vehicle, or bilty",
    empty: "No supply entries match these filters.",
    add: "Add new sale",
    money: "Money received from customers",
    moneyHelp:
      "Shows if customers paid in cash or through the bank, for the dates and customer chosen above.",
    cash: "Received in cash",
    bank: "Received in bank",
    paid: "How received",
    noMoney: "No money received in this period.",
  },
  buy: {
    title: "Purchase (Buy)",
    description:
      "Coal purchased from suppliers. Shows buying rates and amounts only.",
    amount: "Total purchase (buy)",
    parties: "Suppliers",
    search: "Order, supplier, mine, vehicle, or bilty",
    empty: "No purchase entries match these filters.",
    add: "Add new purchase",
    money: "Money paid to suppliers",
    moneyHelp:
      "Shows if you paid in cash or through the bank, for the dates and supplier chosen above.",
    cash: "Paid in cash",
    bank: "Paid by bank",
    paid: "How paid",
    noMoney: "No money paid in this period.",
  },
  bilty: "Bilty",
  onAccount: "On account",
  bankShort: "Bank",
  allMoney: "See all in Account",
  recent: (shown: number, count: number) =>
    `Showing the latest ${shown} of ${count}`,
  average: "Average rate",
  views: "Buy and sell views",
  all: "Buy and sell together",
  preview: "Preview / Print",
  none: "—",
} as const;
