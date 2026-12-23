export const deleting = {
  cancel: "Cancel",
  confirm: "Delete",
  pending: "Deleting…",
  confirmAll: "Delete everything",
  short: "Delete",
  entries: ({
    orders,
    vouchers,
    deliveries,
  }: {
    orders: number;
    vouchers: number;
    deliveries: number;
  }) =>
    [
      `${orders} ${orders === 1 ? "order" : "orders"}`,
      `${vouchers} ${vouchers === 1 ? "receipt or payment" : "receipts or payments"}`,
      ...(deliveries
        ? [
            `${deliveries} ${deliveries === 1 ? "delivery record" : "delivery records"}`,
          ]
        : []),
    ].join(", "),
  customer: {
    action: "Delete customer",
    help: "This removes the customer from every list. If the customer has orders or payments, you are asked once more before they are deleted too.",
    warning:
      "They will be deleted with the customer. The orders also leave the suppliers’ accounts, so supplier balances change. This cannot be undone.",
  },
  supplier: {
    action: "Delete supplier",
    help: "This removes the supplier and its mines from every list. If the supplier has orders or payments, you are asked once more before they are deleted too.",
    warning:
      "They will be deleted with the supplier. The orders also leave the customers’ accounts, so customer balances change. This cannot be undone.",
  },
  mine: {
    action: "Delete mine",
    help: "This erases the mine permanently. It works only if no order uses it.",
  },
  delivery: {
    action: "Delete record",
    help: "This erases the delivery record and all its pickups permanently.",
  },
  pickup: {
    action: "Delete pickup",
    help: "This erases the pickup and adds its weight back to the coal remaining.",
  },
  errors: {
    inUse:
      "This record is used by orders, so it cannot be deleted. Make it inactive instead.",
    changed: "Someone changed these entries just now. Try again.",
    missing: "This record no longer exists.",
    closed:
      "Some entries are in a locked month. Unlock the month in Settings first.",
    denied: "You do not have permission to delete this record.",
    save: "The record could not be deleted. Try again.",
  },
} as const;

export type DeleteEntries = {
  orders: number;
  vouchers: number;
  deliveries: number;
};
export type DeleteResult = {
  error?: keyof typeof deleting.errors;
  entries?: DeleteEntries;
};
