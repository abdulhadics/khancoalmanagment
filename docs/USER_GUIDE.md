# KhanCoalSupplier user guide

## Sign in

Enter the username or email address the Owner assigned to you. On your first sign-in, replace the temporary password with one of your own. If your account uses two-factor authentication, enter the six-digit code shown by your authenticator. For first-time setup, add the key shown on screen to your authenticator before entering a code. The production workspace requires the Owner to complete this setup.

Use the menu by your name to open your profile or sign out. On your profile, you can change your password and sign out every device. Use **Forgot password?** on the sign-in page to request a reset link. Check the inbox associated with your staff account.

## Staff accounts

Open **Settings**, then **Staff accounts**. Choose **Add staff member**, enter their details, and choose the role that matches their duties. Share the temporary password privately. The staff member chooses their own password on first sign-in.

Use **Manage** beside a staff member to change their role, disable their access, or set a new temporary password. These actions end their current sessions. A company must keep at least one active Owner.

## Customers

Open **Customers** and choose **Add customer**. Enter the business name and any contact details. Set a credit limit when the customer has one. The Owner can enter an opening receivable and its effective date when the customer already owes the company money.

Use the search box and status filter to find a customer. Choose **Edit** to update their details or set their status to **Inactive**. The Owner can delete a customer from the list. If the customer has orders, payments, or deliveries, a second confirmation shows how many will be deleted too. A dispatch directory only shows active customers. The customer list shows recorded sales, receipts, and the balance through the current business day.

## Suppliers and mines

Open **Suppliers** and choose **Add supplier**. Enter the company or mine name, contact details, and a default mine when you know it. The Owner can enter an opening payable with the date the balance takes effect.

Open a supplier's record to add or edit mines. Set an active mine as default if the supplier usually dispatches from it. A supplier can have several active mines. The Owner can delete a supplier in the same way, and a mine that no order uses. Use a payable adjustment with a reason to correct the recorded opening balance.

## Company and bank settings

Open **Settings** to update the company name, contact details, and logo used on documents. Choose the currency label, weight label, date format, and grouping style used for amounts. Changes to an order or voucher prefix apply to future numbers.

Use **Bank and cash accounts** to add or rename a payment option. Deactivate accounts that staff should stop selecting. Previously issued records keep their original account details.

## Truck dispatches

Open **Order Entry** or use **New order** in the header. Select the dispatch date and generate the number of rows you need. Choose a customer, supplier, and mine for each truck. Enter the vehicle number, weight, and rates available to your role. Expand **Bilty and notes** to record a slip reference or instructions.

Use **Same supplier for all** and **Same mine for all** when a batch uses one source. **Copy last row down** copies the trip details into a new row with a blank bilty number. Press Tab to move between fields. Ctrl+Enter adds a row. Confirm a repeated vehicle when it is making another trip on the same date.

Choose **Add all orders** to save the batch. Correct any highlighted fields and resubmit with the same form. The Accountant or Owner can price and post the Operator's pending dispatches.

Use **Orders for selected date** to review the saved dispatches. Open **View** for one dispatch or **Preview day report** for the selected date, then print or download it. **Edit** opens the fields allowed by your role. **Duplicate** copies a dispatch into a new form. Owners can delete a dispatch with a reason. It leaves every list and balance, and its order number and audit history are retained.

## Receipts and supplier payments

Open **Account** to record a customer receipt or supplier payment. Use **Quick receive** from the header to open a receipt form while staying on your current screen. Select a party and business date to see the balance on that date. For cash or bank transactions, choose the active account. Enter a reference for bank payments and cheques. Add a note for an adjustment.

Review the amount before saving. If it exceeds the outstanding balance, confirm the advance. Open the new voucher PDF to print the receipt or payment. The customer and supplier tables show the balances after posting.

Use **Account transactions** to find vouchers by party, reference, date, method, or status. The account shows cheques in cash totals at issuance and lists the uncleared amounts separately. Mark a cheque deposited before marking it cleared or bounced. Enter the effective date and a reason for a bounce. The ledger reverses the cheque on that date. An Owner can edit a voucher, which replaces it under a new number, or delete it with a reason. Choose the **Deleted** status to review deleted vouchers.

## Sales and ledgers

Use **Details** to open the sales list, customer ledger, or supplier ledger. The sales list shows orders and totals for the date range and party filters you choose. The Owner can select rows on the visible page and delete them together after entering a reason.

Open **Supply (Sell)** for customers, selling rates, and sales amounts only. Open **Purchase (Buy)** for suppliers, buying rates, and purchase amounts only. Each page has its own filters, totals, preview, and CSV, and shows money moved in cash and through the bank. **Purchase Report** under Reports groups purchases by supplier, mine, date, or truck.

Select a customer or supplier to see its opening balance, movements in the selected period, running balance, and closing balance. Use **Orders** or **Payments** to focus the list. The running balance still includes earlier entries that the filter hides. Open an order or voucher from its ledger row to review the document.

Use **CSV** or **PDF / Print** to export the filtered list across its pages. Narrow the date range when the export prompts you to reduce the result size.

## Reports

Open **Reports → Sales Report** for dispatch count, weight, sales, purchases, and profit. Filter by year, month, date range, customer, or supplier. Group rows by entry, date, customer, supplier, or mine. The summary covers the full filtered period as you move between pages or change grouping.

Use **Customers Report** or **Suppliers Report** to see party balances. The closing balance combines the opening balance and the signed movements in the chosen period. Open a party's report for the individual entries that make up its balance. Choose **PDF / Print** or **CSV** to export the active filters for any of the five reports.

## Dashboard

The dashboard opens to **This month**. Use the period selector to change the date range. Presets run through the current Karachi business date and **This week** starts on Monday. Use **Custom range** to enter both dates. The monthly chart shows twelve months through the selected end date. Expand **View monthly totals** to read exact amounts.

Receivables and supplier dues show outstanding amounts through the selected end date. Cash out and balance in hand cover movements within the selected period. Company counts reflect the current directory. The recent order and voucher lists follow the selected dates and staff permissions. Operators see their own dispatch count, weight, and orders for the current business day.

## Owner administration

Open **Settings** to find **Accounting periods**, **Audit log**, **Accounting integrity**, and **Database backups**.

Choose a month or year and give a reason before locking or reopening it. A year lock and an individual month lock can both apply. Changes to either lock appear in the audit log. Use the log's actor, action, outcome, and date filters to review events.

Use **Accounting integrity** to compare postings to their orders and vouchers or check a party's closing balance. The results identify records to investigate without modifying them.

Use **Download backup** to create an encrypted database archive. Recent jobs show their dates, status, and archive checksums. The Owner dashboard warns when a successful backup is missing or more than 48 hours old. Follow the [backup and recovery procedure](BACKUP_RESTORE.md) when restoring.

## Credit sales and supplier dues

Use **Receivables** to see what customers owe you. Use **Payables** to see what you owe suppliers. Both screens open with **Outstanding only** selected. Choose **All balances** to include settled accounts and advances. Search by party name or code, set a reporting period if needed, and select **Search**. The closing balance includes earlier activity through the end date. The sales, purchases, receipts, payments, and tonnage columns show movement within the selected period.

### Customer credit and receipts

1. In **Order Entry**, create the order with the customer, supplier, mine, dispatch date, net weight, and both rates. Post the order with pricing so the sale reaches the customer ledger.
2. Open **Receivables** and find the customer. Use the row's account action to record a receipt. Enter the actual date and amount received, then choose Cash, Cheque, or the applicable payment method. Choose the account and enter the reference when applicable.
3. Use **View** or **Ledger** on the customer row to see individual sales and receipts. The statement shows dates, weight, sell rate, order value, payment method for receipts, and running balance. For example, a Rs. 50,000 sale followed by a Rs. 20,000 receipt leaves Rs. 30,000 due before any other activity.

### Supplier credit and payments

1. Post the order with the correct supplier, mine, weight, and purchase rate. The purchase value goes to the supplier ledger.
2. Open **Payables**, find the supplier, and use the row's account action to record the amount paid. Enter the date, method, account, and cheque or bank reference as applicable.
3. Open **View** or **Ledger** to see the purchase entries and payments. The statement shows the mine, purchase rate, tonnage, amount, payment method, and running balance. For example, a Rs. 40,000 purchase followed by a Rs. 15,000 payment leaves Rs. 25,000 payable before any other activity.

Receipts and payments reduce the party's balance. The payment method belongs to the receipt or payment entry. One sale or purchase can be followed by multiple payments, and the running balance reflects the party's full activity. Check cheque status in **Account** and use the voucher for its reference and status. Use **Export CSV** or **Preview / Print** to export the current list, or check specific rows before exporting.
