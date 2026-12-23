export const tradeDetails = {
  sell: {
    title: "Supply (Sell)",
    description:
      "Coal supplied to customers. Shows selling rates and amounts only.",
    amount: "Total supply (sell)",
    parties: "Customers",
    search: "Order, customer, vehicle, or bilty",
    empty: "No supply entries match these filters.",
  },
  buy: {
    title: "Purchase (Buy)",
    description:
      "Coal purchased from suppliers. Shows buying rates and amounts only.",
    amount: "Total purchase (buy)",
    parties: "Suppliers",
    search: "Order, supplier, mine, vehicle, or bilty",
    empty: "No purchase entries match these filters.",
  },
  bilty: "Bilty",
  average: "Average rate",
  views: "Buy and sell views",
  all: "Buy and sell together",
  preview: "Preview / Print",
  slip: "Preview slip",
  none: "—",
} as const;
