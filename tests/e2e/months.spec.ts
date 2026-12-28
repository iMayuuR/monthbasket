import { cards, entries, expect, openApp, openCatalog, row, switchRole, test } from "../fixtures";

const sugar = { id: 1, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" };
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

test("the Shopper opens the same month as the List Maker, even before it has items", async ({ page }) => {
  await page.clock.setFixedTime(day(16));
  await openApp(page, { "grocery-monthly-lists": december }, "shopper");
  const month = page.getByLabel("Month", { exact: true });
  await expect(month).toHaveValue("2027-01");
  await expect(page.getByTestId("shopper-empty")).toBeVisible();

  // This month's list is one tap away, and a picked month stays when the role changes.
  await page.getByRole("button", { name: "Open December 2026" }).click();
  await expect(cards(page)).toContainText("साखर");
  await switchRole(page, "List Maker");
  await expect(page.getByRole("heading", { name: "December 2026" })).toBeVisible();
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
  await expect(page.getByLabel("Month", { exact: true })).toHaveValue("2027-01");
});
