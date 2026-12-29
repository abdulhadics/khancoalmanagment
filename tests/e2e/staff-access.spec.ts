import { randomBytes } from "node:crypto";
import { writeFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { hashPassword } from "../../src/server/auth/password";
import { makePrisma } from "../../src/server/db/connect";

const ownerPassword = randomBytes(24).toString("base64url");
const ownerPermanent = randomBytes(24).toString("base64url");
const viewerPassword = randomBytes(24).toString("base64url");
const viewerPermanent = randomBytes(24).toString("base64url");

async function logIn(page: Page, username: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Email or username").fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
}

async function changeTemporaryPassword(page: Page, password: string) {
  await expect(page).toHaveURL(/\/login\/change-password$/);
  await page.getByLabel("New password", { exact: true }).fill(password);
  await page.getByLabel("Confirm new password").fill(password);
  await page.getByRole("button", { name: "Save password" }).click();
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
}

async function createBrowserOwner(
  username: string,
  password: string,
  mustChangePassword: boolean,
) {
  const db = makePrisma(process.env.INTEGRATION_DATABASE_URL!);
  try {
    await db.user.create({
      data: {
        displayName: "Browser Test Owner",
        username,
        email: `${username}@example.test`,
        roleCode: "OWNER",
        credential: {
          create: {
            passwordHash: await hashPassword(password),
            mustChangePassword,
          },
        },
      },
    });
  } finally {
    await db.$disconnect();
  }
}

test("Sales filters search a large directory and keep the chosen historical customer", async ({
  page,
}) => {
  const password = randomBytes(24).toString("base64url");
  const username = "browser-sales-lookup";
  await createBrowserOwner(username, password, false);

  const db = makePrisma(process.env.INTEGRATION_DATABASE_URL!);
  const targetName = "ZZ Historical Foundry 55%";
  let customerId: string;
  try {
    const owner = await db.user.findUniqueOrThrow({ where: { username } });
    const authorship = { createdById: owner.id, updatedById: owner.id };
    await db.customer.createMany({
      data: Array.from({ length: 42 }, (_, index) => ({
        ...authorship,
        name: `AAA Sales Lookup ${index}`,
        nameKey: `aaa sales lookup ${index}`,
        code: `LOOKUP-${index}`,
      })),
    });
    const target = await db.customer.create({
      data: {
        ...authorship,
        name: targetName,
        nameKey: targetName.toLowerCase(),
        code: "LOOKUP-END",
        isActive: false,
      },
    });
    customerId = target.id;
  } finally {
    await db.$disconnect();
  }

  const endpoint = "/reports/party-options";
  expect((await page.request.get(`${endpoint}?kind=customer`)).status()).toBe(
    404,
  );
  await logIn(page, username, password);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  await page.goto("/reports/sales");
  const unfiltered = page.getByRole("button", {
    name: "Customer All customers",
  });
  await unfiltered.press("Enter");
  const lookup = page.getByRole("dialog", { name: "Choose customer" });
  const search = lookup.getByRole("searchbox", {
    name: "Customer name or code",
  });
  await expect(search).toBeFocused();
  await search.fill("55%");
  const match = lookup.getByRole("button", {
    name: /ZZ Historical Foundry 55%/,
  });
  await expect(match).toBeVisible();
  await expect(lookup.getByRole("status")).toHaveText("One matching result.");
  await match.press("Enter");
  await expect(lookup).toBeHidden();
  const selected = page.getByRole("button", {
    name: /Customer ZZ Historical Foundry 55%/,
  });
  await expect(selected).toBeFocused();
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page).toHaveURL(new RegExp(`customerId=${customerId}`));
  await expect(selected).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`/details/sales?customerId=${customerId.toUpperCase()}`);
  await selected.click();
  await expect(search).toBeFocused();
  expect(
    (
      await new AxeBuilder({ page })
        .include("dialog[open]")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await search.press("Escape");
  await expect(lookup).toBeHidden();
  await expect(selected).toBeFocused();
});

test("Owner creates a Viewer whose access is restricted and revoked when disabled", async ({
  page,
  browser,
}) => {
  await createBrowserOwner("browser-owner", ownerPassword, true);
  await page.goto("/settings/users");
  await expect(page).toHaveURL(/\/login$/);
  await logIn(page, "browser-owner", ownerPassword);
  await changeTemporaryPassword(page, ownerPermanent);
  await page.goto("/settings/users/new");
  await page.getByLabel("Full name").fill("Browser Test Viewer");
  await page.getByLabel("Email address").fill("browser-viewer@example.test");
  await page.getByLabel("Username").fill("browser-viewer");
  await page
    .getByRole("combobox", { name: "Role", exact: true })
    .selectOption("VIEWER");
  await page.getByLabel("Temporary password").fill(viewerPassword);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("status")).toHaveText("Staff account created.");
  await page.getByRole("link", { name: "Staff accounts", exact: true }).click();
  const viewerRow = page.getByRole("row", { name: /Browser Test Viewer/ });
  await expect(viewerRow).toBeVisible();

  const viewer = await browser.newPage();
  try {
    await logIn(viewer, "browser-viewer", viewerPassword);
    await changeTemporaryPassword(viewer, viewerPermanent);
    const nav = viewer.getByRole("navigation", { name: "Main navigation" });
    await expect(nav.getByRole("button", { name: "Reports" })).toBeVisible();
    await expect(
      nav.getByRole("link", { name: "Account", exact: true }),
    ).toHaveCount(0);
    await viewer.goto("/account");
    await expect(
      viewer.getByText("Page not found", { exact: true }),
    ).toBeVisible();
    await viewer.goto("/settings/users");
    await expect(
      viewer.getByText("Page not found", { exact: true }),
    ).toBeVisible();

    await viewerRow.getByRole("link", { name: "Manage" }).click();
    await page
      .getByRole("combobox", { name: "Status", exact: true })
      .selectOption("disabled");
    await page.getByRole("button", { name: "Save access" }).click();
    await expect(page.getByText("Account access saved.")).toBeVisible();
    await viewer.goto("/");
    await expect(viewer).toHaveURL(/\/login$/);
  } finally {
    await viewer.close();
  }

  await page.goto("/");
  await page
    .getByLabel("Browser Test Owner, profile menu", { exact: true })
    .click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(page).toHaveURL(/\/login$/);
});

test("Owner records opening balances and configures company settings", async ({
  page,
}) => {
  const password = randomBytes(24).toString("base64url");
  await createBrowserOwner("browser-master-owner", password, false);
  await logIn(page, "browser-master-owner", password);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();

  await page.goto("/customers/new");
  await page
    .getByRole("textbox", { name: "Customer name", exact: true })
    .fill("Browser Foundry");
  await page
    .getByRole("textbox", {
      name: "Old balance (customer already owes you)",
      exact: true,
    })
    .fill("1500.25");
  await page
    .getByRole("button", { name: "Create customer", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Customer saved.");
  await page.goto("/customers?q=Browser+Foundry");
  const customer = page.getByRole("row", { name: /Browser Foundry/ });
  await expect(customer).toContainText(/1,500\.25/);

  await page.goto("/suppliers/new");
  await page
    .getByRole("textbox", { name: "Supplier", exact: true })
    .fill("Browser Colliery");
  await page
    .getByRole("textbox", { name: "Mine number", exact: true })
    .fill("QA-15");
  await page
    .getByRole("textbox", { name: "Mine name", exact: true })
    .fill("Browser Shaft");
  await page
    .getByRole("textbox", {
      name: "Old balance (you already owe, Rs.)",
      exact: true,
    })
    .fill("4000.50");
  await page
    .getByRole("button", { name: "Create supplier", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Browser Colliery", exact: true }),
  ).toBeVisible();
  await page.goto("/suppliers?search=Browser+Colliery");
  const supplier = page.getByRole("row", { name: /Browser Colliery/ });
  await expect(supplier).toContainText(/4,000\.50/);
  await expect(supplier).toContainText(/QA-15/);

  await page.goto("/settings");
  await page
    .getByRole("textbox", { name: "Company name", exact: true })
    .fill("Browser Coal Supplier");
  await page
    .getByRole("combobox", { name: "Date format", exact: true })
    .selectOption("yyyy-MM-dd");
  await page
    .getByRole("button", { name: "Save settings", exact: true })
    .click();
  await expect(
    page.getByText("Company settings saved.", { exact: true }),
  ).toBeVisible();
  await expect(page.locator(".workspace-date")).toHaveText(/\d{4}-\d{2}-\d{2}/);
  await expect(
    page.getByRole("combobox", { name: "Date format", exact: true }),
  ).toHaveValue("yyyy-MM-dd");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});

test("Owner adds dispatch parties in place and posts an exact-priced truck", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  const password = randomBytes(24).toString("base64url");
  await createBrowserOwner("browser-dispatch-owner", password, false);
  await logIn(page, "browser-dispatch-owner", password);
  await page.getByRole("link", { name: "New order", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Order Entry" }),
  ).toBeVisible();

  const draftVehicle = page.getByRole("textbox", { name: "Vehicle number 1" });
  await draftVehicle.fill("KCS-DRAFT");
  const leave = page.waitForEvent("dialog").then(async (prompt) => {
    await prompt.dismiss();
    return prompt.message();
  });
  const [message] = await Promise.all([
    leave,
    page
      .getByRole("navigation", { name: "Main navigation" })
      .getByRole("link", { name: "Dashboard", exact: true })
      .click(),
  ]);
  expect(message).toBe("Leave this page with unsaved changes?");
  await expect(page).toHaveURL(/\/orders(?:\?|$)/);
  await expect(draftVehicle).toHaveValue("KCS-DRAFT");
  await page.getByRole("button", { name: "Add all orders" }).click();
  await expect(
    page.getByRole("alert").filter({
      hasText: "Review the marked dispatch fields, then try again.",
    }),
  ).toBeVisible();
  const invalidField = page.locator('[aria-invalid="true"]:focus');
  await expect(invalidField).toBeFocused();
  await expect(invalidField).toHaveAccessibleDescription(/\S/);

  await page.getByRole("button", { name: "Add customer", exact: true }).click();
  const customer = page.getByRole("dialog", { name: "Add customer" });
  await customer.getByLabel("Business name").fill("Dispatch Test Foundry");
  await customer.getByRole("button", { name: "Add to this dispatch" }).click();
  await expect(customer).toHaveCount(0);
  await expect(
    page.getByRole("combobox", { name: "Customer 1" }),
  ).not.toHaveValue("");
  const dispatchCustomer = await page
    .getByRole("combobox", { name: "Customer 1" })
    .inputValue();

  await page.getByRole("button", { name: "Add supplier", exact: true }).click();
  const supplier = page.getByRole("dialog", { name: "Add supplier" });
  await supplier.getByLabel("Business name").fill("Dispatch Test Mine");
  await supplier.getByLabel("Mine number").fill("WORK-21");
  await supplier.getByLabel("Mine name").fill("Test Mine 21");
  await supplier.getByRole("button", { name: "Add to this dispatch" }).click();
  await expect(supplier).toHaveCount(0);

  await page.getByRole("textbox", { name: "Vehicle number 1" }).fill("KCS-900");
  await page.getByRole("textbox", { name: "Truck weight 1" }).fill("10.005");
  await page.getByRole("textbox", { name: "Purchase rate 1" }).fill("3.00");
  await page.getByRole("textbox", { name: "Sell rate 1" }).fill("5.00");
  await page.getByRole("button", { name: "Add all orders" }).click();
  await expect(page.getByRole("status")).toContainText("1 order saved.");

  let order = page.getByRole("row", { name: /KCS-900/ });
  await expect(order).toContainText(/30\.02/);
  await expect(order).toContainText(/50\.03/);
  await expect(order).toContainText(/20\.01/);
  const slip = await order
    .getByRole("link", { name: "View", exact: true })
    .getAttribute("href");
  expect(slip).toBeTruthy();
  const response = await page.request.get(slip!);
  expect(response.ok()).toBe(true);
  expect(response.headers()["content-type"]).toMatch(/application\/pdf/);
  expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");

  await page.goto("/details/sales?q=KCS-900");
  await expect(
    page.getByRole("heading", { name: "Sales Details", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("row", { name: /KCS-900/ })).toContainText(
    /20\.01/,
  );
  await page.goto(
    `/reports/sales?groupBy=customer&customerId=${dispatchCustomer}`,
  );
  await expect(
    page.getByRole("heading", { name: "Sales Report", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("row", { name: /Dispatch Test Foundry/ }),
  ).toContainText(/20\.01/);

  await page.goto("/?period=today");
  await expect(
    page.getByRole("link", { name: "Today", exact: true }),
  ).toHaveAttribute("aria-current", "page");
  const summary = page.getByLabel("Dispatch and sales totals");
  const salesTotal = summary
    .getByText("Total sales", { exact: true })
    .locator("..")
    .locator("dd")
    .first();
  await expect(salesTotal).toBeVisible();
  const dashboardSales = await salesTotal.innerText();
  await expect(page.getByRole("row", { name: /KCS-900/ })).toBeVisible();
  await page.getByText("View monthly totals", { exact: true }).click();
  await expect(
    page.getByRole("table", { name: "Monthly sales and purchases" }),
  ).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.getByRole("link", { name: "Custom range" }).click();
  await expect(page.getByRole("button", { name: "Apply dates" })).toBeVisible();
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.getByRole("link", { name: "Sales report", exact: true }).click();
  await expect(
    page
      .locator("dl")
      .getByText("Sales", { exact: true })
      .locator("..")
      .locator("dd"),
  ).toHaveText(dashboardSales);

  await page.goto("/orders");
  await order.getByRole("link", { name: "Edit", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Vehicle number", exact: true })
    .fill("KCS-901");
  await page.getByRole("button", { name: "Save changes" }).click();
  order = page.getByRole("row", { name: /KCS-901/ });
  await expect(order).toContainText(/20\.01/);

  await order.getByRole("link", { name: "Delete", exact: true }).click();
  await page
    .getByRole("textbox", { name: "Reason for deleting" })
    .fill("Browser test correction");
  await page.getByRole("button", { name: "Delete order", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("Dispatch saved.");
  await expect(page.getByRole("row", { name: /KCS-901/ })).toHaveCount(0);

  const rowCount = page.getByRole("spinbutton", { name: "Number of entries" });
  await rowCount.fill("6");
  await rowCount.press("Enter");
  await expect(
    page.getByRole("group", { name: "Truck 6", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Add row", exact: true }).click();
  await expect(page.getByText(/7 rows in this batch/)).toBeVisible();
  const dispatchSupplier = await page
    .getByRole("combobox", { name: "Supplier 1" })
    .getByRole("option", { name: /Dispatch Test Mine/ })
    .getAttribute("value");
  expect(dispatchSupplier).toBeTruthy();
  for (let row = 1; row <= 7; row++) {
    await page
      .getByRole("combobox", { name: `Customer ${row}`, exact: true })
      .selectOption(dispatchCustomer);
    await page
      .getByRole("combobox", { name: `Supplier ${row}`, exact: true })
      .selectOption(dispatchSupplier!);
    await page
      .getByRole("textbox", { name: `Vehicle number ${row}`, exact: true })
      .fill(`BATCH-TEST-${row}`);
    await page
      .getByRole("textbox", { name: `Truck weight ${row}`, exact: true })
      .fill("10");
    await page
      .getByRole("textbox", { name: `Purchase rate ${row}`, exact: true })
      .fill("3");
    await page
      .getByRole("textbox", { name: `Sell rate ${row}`, exact: true })
      .fill("5");
  }
  await page.getByRole("button", { name: "Add all orders" }).click();
  await expect(
    page.getByRole("status").filter({ hasText: "7 orders saved." }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View orders for this date" }).click();
  await expect(page.getByRole("row", { name: /BATCH-TEST-/ })).toHaveCount(7);
  const printUrl = await page
    .getByRole("link", { name: "Preview day report" })
    .getAttribute("href");
  const register = await page.request.get(printUrl!);
  expect(register.ok()).toBe(true);
  const registerPdf = await register.body();
  expect(registerPdf.subarray(0, 4).toString()).toBe("%PDF");
  const registerPath = testInfo.outputPath("dispatch-register.pdf");
  await writeFile(registerPath, registerPdf);
  await testInfo.attach("dispatch-register", {
    path: registerPath,
    contentType: "application/pdf",
  });
  await page.goto("/details/sales?q=BATCH-TEST-");
  const pdfLink = page.getByRole("link", { name: "Preview / Print" });
  const csvLink = page.getByRole("link", { name: "CSV", exact: true });
  for (const index of [2, 5]) {
    await page
      .getByRole("row", { name: new RegExp("BATCH-TEST-" + index) })
      .getByRole("checkbox")
      .check();
  }
  await expect(pdfLink).toHaveAttribute("href", /selected=/);
  const csv = await page.request.get((await csvLink.getAttribute("href"))!);
  expect(csv.ok()).toBe(true);
  const exported = await csv.text();
  for (const index of [2, 5]) expect(exported).toContain("BATCH-TEST-" + index);
  for (const index of [1, 3, 4, 6, 7])
    expect(exported).not.toContain("BATCH-TEST-" + index);
  const selectedPdf = await page.request.get(
    (await pdfLink.getAttribute("href"))!,
  );
  expect(selectedPdf.ok()).toBe(true);
  expect((await selectedPdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  for (const index of [2, 5])
    await page
      .getByRole("row", { name: new RegExp("BATCH-TEST-" + index) })
      .getByRole("checkbox")
      .uncheck();
  await expect(pdfLink).not.toHaveAttribute("href", /selected=/);
  await page.goto(
    `/reports/sales?groupBy=entry&customerId=${dispatchCustomer}`,
  );
  const reportRow = page.getByRole("row", { name: /BATCH-TEST-2/ });
  await reportRow.getByRole("checkbox").check();
  const reportCsv = page.getByRole("link", { name: "CSV", exact: true });
  await expect(reportCsv).toHaveAttribute("href", /selected=/);
  const selectedReport = await page.request.get(
    (await reportCsv.getAttribute("href"))!,
  );
  expect(selectedReport.ok()).toBe(true);
  const reportText = await selectedReport.text();
  expect(reportText).toContain("BATCH-TEST-2");
  expect(reportText).not.toContain("BATCH-TEST-5");
});

test("Owner records a quick receipt and a supplier payment with voucher PDFs", async ({
  page,
}) => {
  test.setTimeout(90_000);
  const password = randomBytes(24).toString("base64url");
  await createBrowserOwner("browser-account-owner", password, false);
  await logIn(page, "browser-account-owner", password);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();

  await page.goto("/customers/new");
  await page
    .getByRole("textbox", { name: "Customer name", exact: true })
    .fill("Payment Test Customer");
  await page
    .getByRole("textbox", {
      name: "Old balance (customer already owes you)",
      exact: true,
    })
    .fill("1000.00");
  await page
    .getByRole("button", { name: "Create customer", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText("Customer saved.");
  const customerId = new URL(page.url()).pathname.split("/").at(-1)!;

  await page.goto("/suppliers/new");
  await page
    .getByRole("textbox", { name: "Supplier", exact: true })
    .fill("Payment Test Supplier");
  await page
    .getByRole("textbox", {
      name: "Old balance (you already owe, Rs.)",
      exact: true,
    })
    .fill("900.00");
  await page
    .getByRole("button", { name: "Create supplier", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Payment Test Supplier" }),
  ).toBeVisible();
  const supplierId = new URL(page.url()).pathname.split("/").at(-1)!;

  await page
    .getByRole("button", { name: "Quick receive", exact: true })
    .click();
  const quick = page.getByRole("dialog", { name: "Quick receive" });
  await quick
    .getByRole("combobox", { name: "Customer", exact: true })
    .selectOption(customerId);
  await expect(quick.getByText(/1,000\.00/)).toBeVisible();
  await quick
    .getByRole("combobox", { name: "Bank or cash account", exact: true })
    .selectOption({ label: "Cash" });
  await quick
    .getByRole("textbox", { name: "Amount", exact: true })
    .fill("125.25");
  await quick
    .getByRole("button", { name: "Record receipt", exact: true })
    .click();
  await expect(
    quick.getByRole("status").filter({ hasText: "Voucher recorded." }),
  ).toBeVisible();
  const pdf = await quick
    .getByRole("link", { name: "Preview voucher" })
    .getAttribute("href");
  const response = await page.request.get(pdf!);
  expect(response.headers()["content-type"]).toMatch(/application\/pdf/);
  expect((await response.body()).subarray(0, 4).toString()).toBe("%PDF");
  await quick.getByRole("button", { name: "Close", exact: true }).click();

  await page.goto(
    "/account?customerQ=Payment+Test+Customer&supplierQ=Payment+Test+Supplier",
  );
  const pay = page.getByRole("region", { name: "Supplier payment" });
  const accountPage = /\/account(?:\?|$)/;
  let interruptBalance = true;
  await page.route(accountPage, async (route) => {
    if (interruptBalance && route.request().method() === "POST") {
      interruptBalance = false;
      await route.abort("failed");
    } else {
      await route.continue();
    }
  });
  await pay
    .getByRole("combobox", { name: "Supplier", exact: true })
    .selectOption(supplierId);
  await expect(pay.getByRole("status")).toHaveText("Balance unavailable.");
  await pay.getByRole("button", { name: "Retry balance" }).click();
  await expect(pay.getByRole("status")).toContainText("900.00");
  await page.unroute(accountPage);
  await pay
    .getByRole("combobox", { name: "Bank or cash account", exact: true })
    .selectOption({ label: "Cash" });
  await pay
    .getByRole("textbox", { name: "Amount", exact: true })
    .fill("300.00");
  await pay
    .getByRole("button", { name: "Record payment", exact: true })
    .click();
  await expect(
    pay.getByRole("status").filter({ hasText: "Voucher recorded." }),
  ).toBeVisible();

  const customers = page.locator("#customer-balances");
  const suppliers = page.locator("#supplier-balances");
  await expect(
    customers.getByRole("row", { name: /Payment Test Customer/ }),
  ).toContainText(/874\.75/);
  await expect(
    suppliers.getByRole("row", { name: /Payment Test Supplier/ }),
  ).toContainText(/600\.00/);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => window.scrollTo(0, 0));
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await customers
    .getByRole("row", { name: /Payment Test Customer/ })
    .getByRole("link", { name: "View", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Customer Details", exact: true }),
  ).toBeVisible();
  await expect(page.getByText(/874\.75/).first()).toBeVisible();
  const csvHref = await page
    .getByRole("link", { name: /CSV/i })
    .getAttribute("href");
  expect(csvHref).toBeTruthy();
  const ledgerCsv = await page.request.get(csvHref!);
  expect(ledgerCsv.headers()["content-type"]).toMatch(/text\/csv/);
  expect(await ledgerCsv.text()).toContain("125.25");

  await page.goto(`/details/suppliers?partyId=${supplierId}`);
  await expect(
    page.getByRole("heading", { name: /^Suppliers? Details$/ }),
  ).toBeVisible();
  await expect(page.getByText(/600\.00/).first()).toBeVisible();

  for (const [path, heading, total] of [
    [
      "/reports/customers?q=Payment+Test+Customer",
      "Customers Report",
      /874\.75/,
    ],
    [
      `/reports/customer?partyId=${customerId}`,
      "Single Customer Report",
      /874\.75/,
    ],
    [
      "/reports/suppliers?q=Payment+Test+Supplier",
      "Suppliers Report",
      /600\.00/,
    ],
    [
      `/reports/supplier?partyId=${supplierId}`,
      "Single Supplier Report",
      /600\.00/,
    ],
  ] as const) {
    await page.goto(path);
    await expect(
      page.getByRole("heading", { name: heading, exact: true }),
    ).toBeVisible();
    await expect(page.getByText(total).first()).toBeVisible();
  }

  for (const [path, title, party, balance] of [
    ["receivables", "Receivables", "Payment Test Customer", /874\.75/],
    ["payables", "Payables", "Payment Test Supplier", /600\.00/],
  ] as const) {
    await page.goto(`/reports/${path}?q=${encodeURIComponent(party)}`);
    await expect(
      page.getByRole("heading", { name: title, exact: true }),
    ).toBeVisible();
    await expect(page.getByLabel("Balance", { exact: true })).toHaveValue("1");
    await expect(
      page.getByRole("row", { name: new RegExp(party) }),
    ).toContainText(balance);
    const exportUrl = await page
      .getByRole("link", { name: "Export CSV", exact: true })
      .getAttribute("href");
    expect(exportUrl).toContain("outstanding=1");
    const csv = await page.request.get(exportUrl!);
    expect(csv.ok()).toBe(true);
    expect(await csv.text()).toContain(party);
  }

  const accountUrl = `/account?pay=${supplierId}#supplier-payment`;
  await page.goto(accountUrl);
  const payment = page.getByRole("region", { name: "Supplier payment" });
  const paymentType = payment.getByLabel("Payment type");
  await paymentType.selectOption("BANK_TRANSFER");
  await expect(
    payment.getByText(/requires an active bank account/),
  ).toBeVisible();
  await expect(
    payment.getByRole("button", { name: "Record payment" }),
  ).toBeDisabled();
  await payment
    .getByRole("link", { name: "Open bank and cash settings" })
    .click();
  const settings = page.getByRole("region", { name: "Bank and cash accounts" });
  const addAccount = settings.locator("form").filter({
    has: page.getByRole("button", { name: "Add account", exact: true }),
  });
  await addAccount.getByLabel("Account name").fill("Workflow Bank");
  await addAccount.getByRole("button", { name: "Add account" }).click();
  await expect(
    settings.getByText("Workflow Bank", { exact: true }),
  ).toBeVisible();

  await page.goto(accountUrl);
  for (const method of [
    "BANK_TRANSFER",
    "ONLINE_IBFT",
    "CHEQUE",
    "PAY_ORDER",
    "ADJUSTMENT",
  ]) {
    await paymentType.selectOption(method);
    const bankAccount = payment.getByLabel("Bank or cash account");
    if (method === "ADJUSTMENT") {
      await expect(bankAccount).toHaveCount(0);
      await payment.getByLabel("Notes").fill("Reconciliation test");
    } else {
      await expect(bankAccount.locator("option:checked")).toHaveText(
        "Workflow Bank",
      );
      await payment.getByLabel("Reference number").fill(`TEST-${method}`);
    }
    await payment.getByLabel("Amount", { exact: true }).fill("10");
    await payment.getByRole("button", { name: "Record payment" }).click();
    await expect(paymentType).toHaveValue("CASH");
    await expect(
      payment.getByRole("link", { name: "Preview voucher" }),
    ).toBeVisible();
  }
});

test("customer and supplier directories retain filters on next, previous and direct page jumps", async ({
  page,
}) => {
  const password = randomBytes(24).toString("base64url");
  const username = "browser-directory-pager";
  await createBrowserOwner(username, password, false);
  const db = makePrisma(process.env.INTEGRATION_DATABASE_URL!);
  try {
    const user = await db.user.findUniqueOrThrow({ where: { username } });
    const data = Array.from({ length: 21 }, (_, index) => ({
      code: "PAGER-" + index,
      name: "Directory pager " + index,
      nameKey: "directory pager " + index,
      createdById: user.id,
      updatedById: user.id,
    }));
    await db.customer.createMany({ data });
    await db.supplier.createMany({ data });
  } finally {
    await db.$disconnect();
  }
  await logIn(page, username, password);
  await expect(
    page.getByRole("heading", { name: "Dashboard", exact: true }),
  ).toBeVisible();
  for (const [path, key] of [
    ["customers", "q"],
    ["suppliers", "search"],
  ]) {
    await page.goto("/" + path + "?" + key + "=Directory+pager&status=active");
    const pager = page.getByRole("navigation", { name: "Pagination" });
    await expect(page.locator("tbody tr")).toHaveCount(10);
    await expect(
      pager.getByRole("button", { name: "Previous" }),
    ).toBeDisabled();
    await pager.getByRole("link", { name: "Next" }).click();
    await expect(pager).toContainText("Page 2 of 3");
    await pager.getByLabel("Go to page").fill("3");
    await pager.getByRole("button", { name: "Go", exact: true }).click();
    await expect(pager).toContainText("Page 3 of 3");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    expect(new URL(page.url()).searchParams.get(key)).toBe("Directory pager");
    expect(new URL(page.url()).searchParams.get("status")).toBe("active");
    await pager.getByRole("link", { name: "Previous" }).click();
    await expect(pager).toContainText("Page 2 of 3");
  }
});
