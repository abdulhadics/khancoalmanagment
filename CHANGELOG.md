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
