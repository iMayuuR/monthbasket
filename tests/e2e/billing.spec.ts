import { Page } from "@playwright/test";
import { cards, entries, expect, openApp, openCatalog, row, switchRole, test, thisMonth, TODAY } from "../fixtures";

const today = () => TODAY.toLocaleDateString("en-CA");

const item = (id: number, marathiName: string, name: string, quantity: string) => ({
  id, catalogItemId: 1000 + id, marathiName, name, category: "Pulses", quantity, checked: false,
  addedAt: `2026-12-01T00:00:0${id}.000Z`,
});

const list = {
  "grocery-monthly-lists": {
    [thisMonth()]: { items: [item(1, "तूरडाळ", "Toor Dal", "2 kg"), item(2, "साखर", "Sugar", "1 kg"), item(3, "मैदा", "Maida", "500 gm")] },
  },
};
// Price book: 2 x 157 + 61 + 22.5
const ESTIMATE = "₹398";

const SCAN = {
  isBill: true,
  store: "Reliance Fresh",
  date: today(),
  total: 445,
  lines: [
    { name: "TOOR DAL 1KG", packs: 2, size: "1 kg", amount: 360, listNumber: 1 },
    { name: "MADHUR SUGAR", packs: 1, size: "1 kg", amount: 65, listNumber: 2 },
    { name: "LAYS CHIPS", packs: 1, size: "52 gm", amount: 20, listNumber: 0 },
  ],
};

const summary = (page: Page) => page.getByTestId("month-summary");
const openBills = (page: Page) => page.getByTestId("tab-bills").click();
const lines = (page: Page) => page.getByTestId("bill-line");

async function upload(page: Page) {
  await openBills(page);
  await page.getByRole("button", { name: "Scan bill" }).click();
  const photo = { name: "bill.png", mimeType: "image/png", buffer: await page.screenshot() };
  await page.getByTestId("bill-upload").setInputFiles([photo, photo]);
}

async function scanAndSave(page: Page) {
  await page.route("**/api/bill-scan", (route) => route.fulfill({ json: SCAN }));
  await upload(page);
  await expect(page.getByTestId("bill-total")).toHaveText("₹445");
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByTestId("paid")).toHaveText("₹445");
}

test("a new list has an estimate before any price is typed", async ({ page }) => {
  await openApp(page, list);
  await expect(page.getByTestId("month-total")).toHaveText(ESTIMATE);
  await entries(page).filter({ hasText: "Sugar" }).getByRole("button").click();
  await expect(page.getByTestId("price-source")).toHaveText("₹61 is the usual market price.");
});

test("a scanned bill ticks items, shows what was paid and teaches prices", async ({ page }) => {
  let sent: any;
  await openApp(page, { ...list, "grocery-item-prices": { 1001: 100 } }, "shopper");
  await page.route("**/api/bill-scan", (route) => {
    sent = route.request().postDataJSON();
    return route.fulfill({ json: SCAN });
  });
  await upload(page);
  await expect(lines(page)).toHaveCount(3);
  expect(sent.files.map((file: any) => file.mimeType)).toEqual(["image/jpeg", "image/jpeg"]);
  expect(sent.items[0]).toEqual({ marathiName: "तूरडाळ", name: "Toor Dal", quantity: "2 kg" });
  await expect(lines(page).nth(0).getByLabel("Item on your list")).toHaveValue("1");
  await expect(lines(page).nth(2).getByLabel("Item on your list")).toHaveValue("");
  await page.getByRole("button", { name: "Save bill" }).click();

  await expect(page.getByTestId("paid")).toHaveText("₹445");
  // Typed toor price was 100, so 200 + 61 was expected and 425 was paid.
  await expect(page.getByTestId("bill-difference")).toHaveText("₹164 more than estimated for 2 billed items.");
  await page.getByTestId("tab-cart").click();
  await expect(page.getByTestId("section-completed").getByTestId("shopper-item")).toHaveCount(2);
  await expect(page.getByTestId("section-cart")).toHaveCount(0);
  await expect(cards(page).filter({ hasText: "Toor Dal" }).getByTestId("item-price")).toHaveText("₹360");
  await page.getByTestId("tab-buy").click();
  await expect(page.getByTestId("progress")).toHaveText("2 of 3 picked");

  // Next month starts from the bill: 180 a kilo, not the older typed 100.
  await switchRole(page, "List Maker");
  await page.getByTestId("new-month").click();
  await page.getByTestId("empty-list").getByRole("button", { name: /^Copy/ }).click();
  await entries(page).filter({ hasText: "Toor Dal" }).getByRole("button").click();
  await expect(page.getByTestId("price-source")).toHaveText("₹180 is from your bills.");
  await expect(page.getByTestId("item-total")).toContainText("₹360");
});

test("bills, their photos and the trend survive a reload, and deleting un-learns", async ({ page }) => {
  await openApp(page, list, "shopper");
  await scanAndSave(page);
  await page.reload();
  await openBills(page);
  await summary(page).getByRole("button", { name: "Bills" }).click();
  await expect(page.getByTestId("spending-trend").getByRole("listitem")).toContainText(["₹445"]);
  await page.getByTestId("bill-row").getByRole("button").first().click();
  await page.getByRole("button", { name: "Show photo" }).click();
  await expect(page.getByAltText("Bill from Reliance Fresh")).toHaveCount(2);
  await page.getByRole("button", { name: "Delete bill" }).click();
  await page.getByTestId("confirm").click();
  await expect(page.getByTestId("bill-row")).toHaveCount(0);
  await page.getByRole("button", { name: "Close" }).click();
  await expect(page.getByTestId("month-total")).toHaveText(ESTIMATE);
  await expect(page.getByTestId("paid")).toHaveCount(0);
});

test("a bill can be typed in, and closing it by mistake asks first", async ({ page }) => {
  await openApp(page, list, "shopper");
  await openBills(page);
  await page.getByRole("button", { name: "Scan bill" }).click();
  await page.getByRole("button", { name: "Type it in" }).click();
  await expect(lines(page)).toHaveCount(3);
  await expect(page.getByRole("button", { name: "Save bill" })).toBeDisabled();
  await lines(page).nth(1).getByLabel("Amount paid").fill("58.50");
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("confirm-dialog")).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(lines(page).nth(1).getByLabel("Amount paid")).toHaveValue("58.50");
  await lines(page).nth(0).getByLabel("Amount paid").fill("30000");
  await expect(lines(page).nth(0)).toContainText("This price looks unusual");
  await lines(page).nth(0).getByLabel("Amount paid").fill("300");
  await page.getByLabel("Total paid").fill("400");
  await expect(page.getByTestId("check-bill")).toContainText("An item may be missing");
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByTestId("paid")).toHaveText("₹400");
  await page.getByTestId("tab-buy").click();
  await expect(page.getByTestId("progress")).toHaveText("2 of 3 picked");
});

test("the budget counts money paid plus what is left to buy", async ({ page }) => {
  await openApp(page, list);
  await page.getByLabel("Budget for the month").fill("500");
  await expect(page.getByTestId("budget-left")).toHaveText("₹103 left");
  await switchRole(page, "Shopper");
  await scanAndSave(page);
  await expect(page.getByTestId("budget-left")).toHaveText("₹33 left in the budget"); // 500 - 445 - 22.5
});

test("without an AI key the scan says so and typing still works", async ({ page }) => {
  await openApp(page, list, "shopper");
  await upload(page);
  await expect(page.getByTestId("add-bill").getByRole("alert")).toContainText("Gemini API key");
  await expect(page.getByRole("button", { name: "Type it in" })).toBeVisible();
  await page.getByRole("button", { name: "Open Settings" }).click();
  await expect(page.getByTestId("settings")).toBeVisible();
});

test("a photo that is not a bill is explained", async ({ page }) => {
  await page.route("**/api/bill-scan", (route) =>
    route.fulfill({ json: { isBill: false, store: "", date: "", total: 0, lines: [] } })
  );
  await openApp(page, list, "shopper");
  await upload(page);
  await expect(page.getByTestId("add-bill").getByRole("alert")).toContainText("No bill items found");
});

test("the scan endpoint refuses anything but photos and PDFs", async ({ request }) => {
  const post = (data: unknown) => request.post("/api/bill-scan", { data: data as object });
  expect((await post({})).status()).toBe(400);
  expect((await post({ files: [{ mimeType: "text/html", base64: "eA==" }] })).status()).toBe(400);
  expect((await post({ files: [{ mimeType: "image/jpeg", base64: "eA==" }] })).status()).toBe(401);
});

test("bills reach the other phone, and a delete does too", async ({ page, cloud, browser }) => {
  await openApp(page, list, "shopper");
  await scanAndSave(page);
  await expect.poll(() => cloud.tables.bills.length).toBe(1);

  const other = await browser.newContext();
  await cloud.connect(other);
  const phone = await other.newPage();
  await openApp(phone, {}, "shopper");
  await openBills(phone);
  await expect(phone.getByTestId("paid")).toHaveText("₹445");
  await summary(phone).getByRole("button", { name: "Bills" }).click();
  await phone.getByTestId("bill-row").getByRole("button").first().click();
  await phone.getByRole("button", { name: "Show photo" }).click();
  await expect(phone.getByText("There is no photo on this device")).toBeVisible();
  await phone.getByRole("button", { name: "Delete bill" }).click();
  await phone.getByTestId("confirm").click();
  await expect.poll(() => cloud.tables.bills.length).toBe(0);

  await page.reload();
  await openBills(page);
  await expect(page.getByTestId("month-total")).toBeVisible();
  await expect(page.getByTestId("paid")).toHaveCount(0);
  await other.close();
});

test("items added from the catalog are priced right away", async ({ page }) => {
  await openApp(page);
  await openCatalog(page);
  await row(page, "Sugar").getByRole("button").first().click();
  await page.getByTestId("catalog").getByRole("button", { name: "Done" }).click();
  await expect(page.getByTestId("month-total")).toHaveText("₹122");
});
