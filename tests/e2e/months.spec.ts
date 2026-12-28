import { cards, entries, expect, openApp, openCatalog, row, switchRole, test } from "../fixtures";

const sugar = { id: 1, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" };
const maida = { ...sugar, id: 2, marathiName: "मैदा", name: "Maida" };
const december = { "2026-12": { items: [sugar] } };
const day = (date: number) => new Date(2026, 11, date, 12);

test("from the 16th the List Maker starts on next month's list", async ({ page }) => {
  await page.clock.setFixedTime(day(16));
  await openApp(page, { "grocery-monthly-lists": december });
  await expect(page.getByRole("heading", { name: "January 2027" })).toBeVisible();
  await expect(page.getByTestId("new-month")).toContainText("Feb 2027");
  await page.getByRole("button", { name: /^Copy Dec/ }).click();
  await expect(entries(page)).toContainText("साखर");

  // This month is still one tap away.
  await page.getByTestId("month-selector").getByRole("button", { name: "Dec 2026" }).click();
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
});

test("the Shopper moves to next month's list once it has items, but not mid-shopping", async ({ page, cloud }) => {
  await page.clock.setFixedTime(day(20));
  await openApp(page, { "grocery-monthly-lists": december }, "shopper");
  const month = page.getByLabel("Month", { exact: true });
  await expect(month).toHaveValue("2026-12");
  await page.getByRole("checkbox").click();

  await expect.poll(() => cloud.items("2026-12")[0]?.checked).toBe(true);
  cloud.tables.months.push({ user_id: "default_user", month_key: "2027-01", items: JSON.stringify([maida]), budget: null });
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect.poll(() => page.evaluate(() => localStorage.getItem("grocery-monthly-lists"))).toContain("2027-01");
  await expect(month).toHaveValue("2026-12");

  await page.reload();
  await expect(month).toHaveValue("2027-01");
  await expect(cards(page)).toContainText("मैदा");
});

test("an app left open moves on when it is opened again on the 16th", async ({ page }) => {
  await page.clock.setFixedTime(day(15));
  await openApp(page, { "grocery-monthly-lists": december });
  const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
  await openCatalog(page);

  // Not while the catalog is open.
  await page.clock.setFixedTime(day(16));
  await comeBack();
  await row(page, "Maida").getByRole("button").first().click();
  await page.getByTestId("catalog").getByRole("button", { name: "Done" }).click();
  await expect(entries(page)).toHaveCount(2);

  await comeBack();
  await expect(page.getByRole("heading", { name: "January 2027" })).toBeVisible();
  await switchRole(page, "Shopper");
  await expect(page.getByLabel("Month", { exact: true })).toHaveValue("2026-12");
});
