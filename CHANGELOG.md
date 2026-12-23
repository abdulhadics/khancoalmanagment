# Changelog

## Unreleased

- Established the Windows-native Next.js workspace and responsive navigation.
- Added versioned PostgreSQL migrations, exact decimal order calculation, the first-Owner bootstrap, transactional sequence reservation, request replay protection, and append-only audit storage.
- Added staff sign-in, role checks, first-use password changes, two-factor enrollment, recovery links, and Owner staff administration.
- Added customer and supplier records, supplier mines, dated opening balances, company document settings, and bank and cash account management.
- Added bulk truck dispatches, live pricing previews, scoped posting and corrections, date registers, and printable dispatch slips.
- Added customer receipts, supplier payments, real-time dated balance previews, bank and cash vouchers, and audited cheque and reversal workflows.
- Added Sales Details, customer and supplier ledgers, running balances, and filtered PDF and CSV exports.
- Added five sales and party reports, shared reconciliation queries, and role-controlled PDF and CSV exports.
- Added the dashboard with period filters, report-matched sales totals, monthly comparisons, outstanding balances, and recent activity.
- Added Owner-only accounting period controls, audit history, reconciliation tools, and encrypted database backup and recovery.
- Added Windows release staging and installer preflight, lightweight request diagnostics, and broader accessibility and performance checks. Reduced repeated dashboard and account ledger queries.
- Added search for large Sales party directories and reduced repeated ledger scans in Account and Dashboard. Account now ranks outstanding balances by amount.
- Added dispatch error focus and descriptions, a sidebar warning for unsaved work, and loading and retry feedback for payment balance lookups.
- Added separate Supply (Sell) and Purchase (Buy) pages under Details, each with its own filters, totals, CSV, and PDF.
- Added an on-screen preview with print and download for slips, registers, vouchers, ledgers, and reports.
- Added Delete for unused customers, suppliers, and mines, and for delivery records and pickups. Added Edit for expenses and delivery records. Order, voucher, and expense voids are now labelled Delete, and deleted entries leave the lists and ledgers while the audit history remains.
- Alerts now follow current balances and close when nothing is due. The bulk delete confirmation button is visible again.
- The restricted database role needs the updated `scripts/grant-database-access.sql` for expenses, deliveries, notifications, and deletion.
- Customers and suppliers can be deleted together with their orders, receipts, payments, and deliveries after a second confirmation that shows the counts. Unused records are still erased directly.
- Receipts and payments can be edited. The wrong voucher is deleted and the corrected one is recorded in the same step.
- Purchase and sales pages show how money moved (cash or bank), link each truck to its payment, and are available from the main menu. Added a Purchase Report with PDF and CSV.
- Fixed adding customers with landline, international, spaced, or "0" phone numbers, and amounts typed with commas such as 50,000 or 1,00,000.
- Every list now has the same View, Edit, Pay or Receive, and Delete buttons, pinned in view, with money columns visible on a laptop screen. Truck entry uses one line per truck.
- Added task buttons to the dashboard, plain filter wording, a rows-per-page choice, and a More options section for rarely used filters.
- Same-day corrections no longer appear as reversal lines in ledgers. Deleted vouchers no longer appear in the dashboard's recent transactions.
- Fixed server errors when an Operator opens Expenses or a Viewer opens Deliveries, and sideways scrolling of the customer and supplier pages on phones.
- Updated the transitive mysql2 package to a release without known vulnerabilities.
