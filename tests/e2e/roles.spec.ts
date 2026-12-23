import { entries, expect, openApp, switchRole, test, thisMonth } from "../fixtures";

const list = {
  "grocery-monthly-lists": {
    [thisMonth()]: {
      items: [
        { id: 1, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", price: 50, checked: false, addedAt: "2026-12-01T00:00:00.000Z" },
        { id: 2, marathiName: "मैदा", name: "Maida", category: "Pulses", quantity: "1 kg", price: 40, checked: false, addedAt: "2026-12-01T00:00:01.000Z" },
      ],
    },
  },
};

test("the role is asked once after login, remembered, and forgotten when the app is locked", async ({ page }) => {
  const login = async () => {
    await page.getByLabel("Family password").fill("test-password");
    await page.getByRole("button", { name: "Open list" }).click();
    await expect(page.getByTestId("role-screen")).toBeVisible();
  };
  await page.goto("/");
  await login();
  await page.getByRole("button", { name: "Shopper" }).click();
  await expect(page.getByTestId("shopper-view")).toBeVisible();
  await expect(page.getByTestId("role-screen")).toHaveCount(0);
  await page.reload();
  await expect(page.getByTestId("shopper-view")).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Lock the app" }).click();
  await login();
});

test("each role has its own tools for the same list", async ({ page }) => {
  await openApp(page, list);
  await expect(page.getByTestId("bar-total")).toHaveText("₹90");
  await expect(page.getByRole("checkbox")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scan bill" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add items" })).toBeVisible();

  await switchRole(page, "Shopper");
  await expect(page.getByTestId("new-month")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Add items" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Scan bill" })).toBeVisible();
  await page.getByRole("checkbox", { name: "साखर in cart" }).click();
  await expect(page.getByTestId("section-cart")).toContainText("Sugar");
  await expect(page.getByTestId("progress")).toHaveText("1 of 2 picked");
  await expect(page.getByTestId("bar-total")).toHaveText("₹50");
  await page.getByRole("button", { name: "Edit मैदा" }).click();
  await expect(page.getByTestId("item-sheet")).toBeVisible();
  await page.getByTestId("item-sheet").getByRole("button", { name: "Done" }).click();

  await switchRole(page, "List Maker");
  await expect(page.getByTestId("section-completed")).toContainText("Sugar");
  await expect(entries(page)).toHaveCount(2);
});

test("the theme can be changed on the role screen and carries over", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await openApp(page);
  await page.getByTestId("switch-role").click();
  await page.getByTestId("theme-toggle").click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.getByRole("button", { name: "Shopper" }).click();
  await expect(page.getByTestId("shopper-view").getByTestId("theme-toggle")).toHaveAccessibleName("Switch to dark theme");
});

test("nothing is cut off on a small phone, even when sync fails", async ({ page, cloud }) => {
  await page.setViewportSize({ width: 360, height: 640 });
  cloud.failing = true;
  await openApp(page, list, "shopper");
  await expect(page.getByRole("button", { name: "Not synced" })).toBeVisible();
  const box = (await page.getByTestId("switch-role").boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(360);
  await page.getByTestId("switch-role").click();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
