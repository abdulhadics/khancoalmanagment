export const purchaseReportMessages = {
  title: "Purchase Report",
  description:
    "See how much coal you bought, from whom, from which mine, and for how much.",
  groupBy: "Show by",
  groups: {
    entry: "Each truck",
    date: "Date",
    customer: "Customer",
    supplier: "Supplier",
    mine: "Mine",
  },
  groupColumn: {
    entry: "Order no.",
    date: "Date",
    customer: "Customer",
    supplier: "Supplier",
    mine: "Mine",
  },
  average: "Average rate",
  grandTotal: "Grand total",
  empty: "No purchases match these filters.",
  emptyHelp: "Choose other dates or another supplier.",
} as const;
