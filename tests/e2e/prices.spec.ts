import { Page } from "@playwright/test";
import { expect, openApp, openCatalog, row, test } from "../fixtures";

async function startUpdate(page: Page) {
  await page.getByRole("button", { name: /settings/i }).click();
  await page.getByRole("button", { name: "Update prices with AI" }).click();
}

const sheet = (page: Page) => page.getByTestId("price-update");

test("prices AI finds are saved only after approval, reach the cloud, and can be undone", async ({ page, cloud }) => {
  // Every item named here gets this price, whichever batch it is in.
  const FOUND: Record<string, object> = {
    "Toor Dal": { price: 174, size: "1 kg", site: "jiomart.com" },
    Rice: { price: 385, size: "5 kg", site: "bigbasket.com" },
    Lemon: { price: 60, size: "1 piece", site: "example.com" },
  };
  await page.route("**/api/price-check", (route) => {
    const { items } = route.request().postDataJSON();
    const found = items.flatMap((item: any, i: number) =>
      FOUND[item.englishName] ? [{ number: i + 1, ...FOUND[item.englishName] }] : []
    );
    return route.fulfill({ json: { found } });
  });
  await openApp(page);
  await startUpdate(page);

  const dal = sheet(page).getByRole("listitem").filter({ hasText: "Toor Dal" });
  await expect(dal).toContainText("₹157 ₹174");
  await expect(dal).toContainText("per kg, +11%");
  await expect(sheet(page).getByRole("listitem").filter({ hasText: "तांदूळ" })).toContainText("₹1,900 ₹2,090");
  await expect(sheet(page).getByRole("listitem").filter({ hasText: "Lemon" }).getByRole("checkbox")).not.toBeChecked();
  await sheet(page).getByRole("button", { name: "Save 2 prices" }).click();

  await expect
    .poll(() => JSON.parse(cloud.tables.prices[0]?.prices ?? "{}"))
    .toMatchObject({ "market:kg:toor-dal": 174, "market:kg:rice": 77 });
  await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click();
  await openCatalog(page);
  await expect(row(page, "Toor Dal").getByTestId("catalog-price")).toContainText("157");
});

test("a failed price check changes nothing and can be tried again", async ({ page }) => {
  let fail = true;
  await page.route("**/api/price-check", (route) =>
    fail ? route.fulfill({ status: 502, json: { error: "AI is not available right now." } }) : route.fulfill({ json: { found: [] } })
  );
  await openApp(page);
  await startUpdate(page);
  await expect(sheet(page).getByRole("alert")).toContainText("No price was changed.");
  fail = false;
  await sheet(page).getByRole("button", { name: "Try again" }).click();
  await expect(sheet(page)).toContainText("AI found no price that changed.");
});
