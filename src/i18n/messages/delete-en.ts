export const deleting = {
  cancel: "Cancel",
  confirm: "Delete",
  pending: "Deleting…",
  customer: {
    action: "Delete customer",
    help: "This erases the customer permanently. It works only if the customer has no orders, payments, balance, or deliveries.",
  },
  supplier: {
    action: "Delete supplier",
    help: "This erases the supplier and its mines permanently. It works only if the supplier has no orders, payments, or balance.",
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
      "This record has entries in the accounts, so it cannot be deleted. Make it inactive instead.",
    missing: "This record no longer exists.",
    closed: "This accounting period is locked.",
    denied: "You do not have permission to delete this record.",
    save: "The record could not be deleted. Try again.",
  },
} as const;

export type DeleteResult = { error?: keyof typeof deleting.errors };
