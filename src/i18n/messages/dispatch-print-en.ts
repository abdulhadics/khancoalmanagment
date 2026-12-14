export const dispatchPrint = {
  slip: "Dispatch slip",
  day: "Daily dispatch register",
  order: "Order no.",
  date: "Dispatch date",
  customer: "Customer",
  supplier: "Supplier",
  mine: "Mine",
  vehicle: "Vehicle",
  weight: "Weight",
  bilty: "Bilty / slip no.",
  status: "Status",
  buy: "Buy amount",
  sell: "Sell amount",
  profit: "Profit",
  notes: "Notes",
  posted: "Posted",
  pending: "Pending pricing",
  total: "Total",
  entryCount: (count: string) => `${count} dispatches`,
  empty: "No dispatches match this date.",
  invalidDate: "Choose a valid dispatch date.",
  tooMany:
    "This date has too many dispatches for one PDF. Print individual slips or use the report filters.",
  units: { TON: "Ton", TONNE: "Tonne", MT: "MT" },
  missing: "-",
} as const;

export const partyDispatchSlips = {
  customer: { title: "Customer Delivery Slip", filename: "customer-delivery" },
  supplier: {
    title: "Supplier Collection Slip",
    filename: "supplier-collection",
  },
} as const;
