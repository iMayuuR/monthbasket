import { cards, entries, expect, openApp, openCatalog, row, switchRole, test, thisMonth } from "../fixtures";

test("the password screen does not show the password", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("body")).not.toContainText("test-password");
  await page.getByLabel("Family password").fill("wrong");
  await page.getByRole("button", { name: "Open list" }).click();
  await expect(page.getByText("That password is not right")).toBeVisible();
  await page.getByLabel("Family password").fill("test-password");
  await page.getByRole("button", { name: "Open list" }).click();
  await page.getByRole("button", { name: "List Maker" }).click();
  await expect(page.getByTestId("empty-list")).toBeVisible();
});

test("theme button changes the page and is remembered", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await openApp(page);
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(await background()).toBe("rgb(255, 255, 255)");
  await page.getByTestId("theme-toggle").click();
  expect(await background()).toBe("rgb(0, 0, 0)");
  await page.reload();
  await expect(page.getByTestId("theme-toggle")).toHaveAccessibleName("Switch to light theme");
  expect(await background()).toBe("rgb(0, 0, 0)");
});

test.describe("choosing items", () => {
  test("one tap adds the usual quantity, and the same item is never added twice", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    await row(page, "Sugar").getByRole("button").first().click();
    await row(page, "Toor Dal").getByRole("button").first().click();
    await expect(page.getByTestId("catalog-list-count")).toHaveText("2 items");
    await expect(row(page, "Sugar").getByLabel("In list")).toBeVisible();

    await row(page, "Sugar").getByRole("button").first().click();
    await expect(page.getByTestId("item-sheet")).toBeVisible();
    await page.getByRole("button", { name: "500 gm", exact: true }).click();
    await page.getByTestId("item-sheet").getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("catalog-list-count")).toHaveText("2 items");
    await expect(row(page, "Sugar")).toContainText("500 gm");

    await page.getByRole("button", { name: "Remove तूरडाळ" }).click();
    await page.getByTestId("catalog").getByRole("button", { name: "Done" }).click();
    await expect(entries(page)).toHaveCount(1);
    await expect(entries(page)).toContainText("साखर");
  });

  test("a typed quantity is used even while searching", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    await page.getByLabel("Search items").fill("wheat");
    await row(page, "Wheat").getByRole("button").first().click();
    await row(page, "Wheat").getByRole("button").first().click();
    await page.getByLabel("Other quantity").fill("7 kg");
    await page.getByRole("button", { name: "Set", exact: true }).click();
    await expect(row(page, "Wheat")).toContainText("7 kg");

    // The family's choice becomes the usual quantity.
    await page.getByTestId("item-sheet").getByRole("button", { name: "Done" }).click();
    await page.getByRole("button", { name: "Remove गहू" }).click();
    await expect(row(page, "Wheat")).toContainText("7 kg");
  });

  test("the approximate amount shows while the list is being made", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    const rice = page.getByTestId("catalog-item-1");
    await expect(rice.getByTestId("catalog-price")).toHaveText("~₹1,900");
    await rice.getByRole("button").first().click();
    await expect(page.getByTestId("catalog-list-total")).toHaveText("approx ₹1,900");
    await page.getByRole("button", { name: "Remove तांदूळ" }).click();
    await expect(page.getByTestId("catalog-list-total")).toHaveCount(0);
  });

  test("rice is bought by the गोण, with its own price", async ({ page }) => {
    await openApp(page, { "user-quantity-preferences": { "तांदूळ": ["5 kg"] }, "grocery-item-prices": { "1": 60 } });
    await openCatalog(page);
    const rice = page.getByTestId("catalog-item-1");
    await expect(rice).toContainText("1 गोण");
    await rice.getByRole("button").first().click();
    await rice.getByRole("button").first().click();
    await expect(page.getByRole("group", { name: "Quantity" })).not.toContainText("kg");
    await expect(page.getByTestId("price-source")).toContainText("₹1900");
    await page.getByLabel("Price for 1 गोण").fill("1500");
    await page.getByRole("button", { name: "2 गोण" }).click();
    await expect(page.getByTestId("item-total")).toContainText("₹3,000");
    await page.getByLabel("Other quantity").fill("5 kg");
    await page.getByRole("button", { name: "Set", exact: true }).click();
    await expect(page.getByLabel("Price for 1 kg")).toHaveValue("");
    await expect(page.getByTestId("item-total")).toContainText("₹300");
  });

  test("a quantity nobody buys is corrected, with a sensible price", async ({ page }) => {
    await openApp(page, {
      "grocery-item-prices": { "77": 0.3 },
      "grocery-monthly-lists": {
        [thisMonth()]: {
          items: [{ id: 1, catalogItemId: 77, marathiName: "डेटॉल", name: "Dettol", category: "Personal Care", quantity: "250 लिटर", price: 0.3, checked: false, addedAt: "2026-12-01T00:00:00.000Z" }],
        },
      },
    });
    await expect(entries(page)).toContainText("250 ml");
    await expect(page.getByTestId("month-total")).toHaveText("₹140");
  });

  test("an unknown name can be added as a new item", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    await page.getByLabel("Search items").fill("टोफू");
    await page.getByTestId("add-custom-item").click();
    await expect(page.getByLabel("Marathi name")).toHaveValue("टोफू");
    await page.getByLabel("English name").fill("Tofu");
    await page.getByLabel("Category").selectOption("Dairy");
    await page.getByLabel("Usual quantity").fill("200 gm");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("catalog-list-count")).toHaveText("1 item");
    await page.reload();
    await expect(entries(page)).toContainText("200 gm");
    await openCatalog(page);
    await expect(row(page, "Tofu")).toBeVisible();
  });

  test("edits to built-in items and deletions survive a reload", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    await page.getByRole("button", { name: "Edit catalog" }).click();
    await row(page, "Wheat").getByRole("button").click();
    await page.getByLabel("English name").fill("Sharbati Wheat");
    await page.getByRole("button", { name: "Save" }).click();
    await row(page, "Oats").getByRole("button").click();
    await page.getByRole("button", { name: "Delete" }).click();
    await page.reload();
    await openCatalog(page);
    await expect(row(page, "Sharbati Wheat")).toBeVisible();
    await expect(row(page, "Oats")).toHaveCount(0);
  });
});

test.describe("the month's list", () => {
  const list = {
    "grocery-monthly-lists": {
      [thisMonth()]: {
        items: [
          { id: 1, catalogItemId: 2, marathiName: "तूरडाळ", name: "Toor Dal", category: "Pulses", quantity: "500 gm", price: 170, checked: false, addedAt: "2026-12-01T00:00:00.000Z" },
          { id: 2, catalogItemId: 9, marathiName: "गहू", name: "Wheat", category: "Grains", quantity: "5 kg", price: 60, checked: false, addedAt: "2026-12-01T00:00:01.000Z" },
        ],
      },
    },
  };

  test("buying, totals and budget", async ({ page }) => {
    await openApp(page, list);
    await expect(page.getByTestId("month-total")).toHaveText("₹385");
    await switchRole(page, "Shopper");
    await page.getByRole("checkbox", { name: "तूरडाळ in cart" }).click();
    await switchRole(page, "List Maker");
    await expect(page.getByTestId("progress")).toHaveText("1 of 2 bought");
    await expect(page.getByTestId("section-completed").getByTestId("monthly-item")).toContainText("Toor Dal");
    await page.getByLabel("Budget for the month").fill("300");
    await expect(page.getByTestId("budget-left")).toHaveText("₹85 over budget");
    await page.reload();
    await expect(page.getByTestId("progress")).toHaveText("1 of 2 bought");
  });

  test("price is remembered for the item", async ({ page }) => {
    await openApp(page, list);
    await entries(page).filter({ hasText: "Wheat" }).getByRole("button").click();
    await page.getByLabel("Price for 1 kg").fill("80");
    await expect(page.getByTestId("item-total")).toContainText("₹400");
    await page.getByTestId("item-sheet").getByRole("button", { name: "Done" }).click();
    await page.getByTestId("new-month").click();
    await openCatalog(page);
    await row(page, "Wheat").getByRole("button").first().click();
    await page.getByTestId("catalog").getByRole("button", { name: "Done" }).click();
    await expect(page.getByTestId("month-total")).toHaveText("₹400");
  });

  test("removing and clearing can be undone", async ({ page }) => {
    await openApp(page, list);
    await entries(page).filter({ hasText: "Wheat" }).getByRole("button").click();
    await page.getByTestId("remove-item").click();
    await expect(entries(page)).toHaveCount(1);
    await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click();
    await expect(entries(page)).toHaveCount(2);

    await page.getByRole("button", { name: "Month options" }).click();
    await page.getByRole("button", { name: "Clear list" }).click();
    await page.getByTestId("confirm").click();
    await expect(page.getByTestId("empty-list")).toBeVisible();
    await page.getByTestId("toast").getByRole("button", { name: "Undo" }).click();
    await expect(entries(page)).toHaveCount(2);
  });

  test("a new month stays, and copies the last list", async ({ page }) => {
    await openApp(page, list);
    await page.getByTestId("new-month").click();
    await page.getByTestId("empty-list").getByRole("button", { name: /^Copy/ }).click();
    await expect(entries(page)).toHaveCount(2);
    await page.reload();
    await expect(page.getByTestId("month-selector").getByRole("button")).toHaveCount(3);
    await expect(entries(page)).toHaveCount(2);
  });
});

test.describe("cloud sync", () => {
  test("two devices see each other's items, and an idle app writes nothing", async ({ page, cloud, browser }) => {
    await openApp(page);
    await openCatalog(page);
    await row(page, "Sugar").getByRole("button").first().click();
    await expect.poll(() => cloud.items(thisMonth()).length).toBe(1);

    const other = await browser.newContext();
    await cloud.connect(other);
    const phone = await other.newPage();
    await openApp(phone, {}, "shopper");
    await expect(cards(phone)).toContainText("साखर");
    await phone.getByRole("checkbox").click();
    await expect.poll(() => cloud.items(thisMonth())[0].checked).toBe(true);

    await page.waitForTimeout(1500);
    const writes = cloud.writes;
    await page.reload();
    await expect(page.getByTestId("progress")).toHaveText("1 of 1 bought");
    await page.waitForTimeout(1500);
    expect(cloud.writes).toBe(writes);
    await other.close();
  });

  test("a failed read never overwrites the cloud", async ({ page, cloud }) => {
    cloud.tables.months.push({ user_id: "default_user", month_key: thisMonth(), items: JSON.stringify([
      { id: 9, marathiName: "पोहे", name: "Poha", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" },
    ]), budget: 5000 });
    cloud.failing = true;
    await openApp(page);
    await expect(page.getByRole("button", { name: "Not synced" })).toBeVisible();
    await openCatalog(page);
    await row(page, "Sugar").getByRole("button").first().click();
    await page.getByTestId("catalog").getByRole("button", { name: "Done" }).click();
    await page.waitForTimeout(1200);
    expect(cloud.writes).toBe(0);

    cloud.failing = false;
    await page.getByRole("button", { name: "Not synced" }).click();
    await page.getByRole("button", { name: "Sync now" }).click();
    await expect.poll(() => cloud.items(thisMonth()).length).toBe(2);
    await expect(page.getByLabel("Budget for the month", { exact: true })).toHaveValue("5000");
  });

  test("a deleted month does not come back", async ({ page, cloud }) => {
    await openApp(page);
    await page.getByTestId("new-month").click();
    await expect.poll(() => cloud.tables.months.length).toBe(1);
    await page.getByRole("button", { name: "Month options" }).click();
    await page.getByRole("button", { name: "Delete month" }).click();
    await page.getByTestId("confirm").click();
    await expect.poll(() => cloud.tables.months.length).toBe(0);
    await page.reload();
    await expect(page.getByTestId("month-selector").getByRole("button")).toHaveCount(2);
  });

  test("old catalog rows are converted once, without duplicates", async ({ page, cloud }) => {
    const old = (id: number, marathi_name: string, english_name: string) => ({
      id, user_id: "default_user", marathi_name, english_name, category: "Dairy", typical_quantity: "200 gm",
    });
    cloud.tables.catalog = [old(501, "मीठ - 1 kg", "Sweet"), old(502, "टोफू", "Tofu"), old(503, "तांदूळ", "Rice")];
    await openApp(page);
    await expect.poll(() => cloud.tables.catalog.map((r) => [r.english_name, Boolean(r.item_id)])).toEqual([["Tofu", true]]);
    await openCatalog(page);
    await expect(row(page, "Tofu")).toHaveCount(1);
    await expect(row(page, "तांदूळ")).toHaveCount(1);
  });
});

test.describe("AI", () => {
  test("proposes corrections and saves only the ticked ones", async ({ page }) => {
    await page.route("**/api/ai", (route) =>
      route.fulfill({
        json: {
          items: [
            { id: 1, marathiName: "कोलम तांदूळ", englishName: "Kolam Rice", category: "Grains", typicalQuantity: "5 kg", suggestedQuantities: ["5 kg"], reason: "More exact name" },
            { id: 9, marathiName: "गहू", englishName: "Whole Wheat", category: "Grains", typicalQuantity: "5 kg", suggestedQuantities: ["5 kg"], reason: "Clearer" },
            { id: 777, marathiName: "x", englishName: "Made up", category: "Grains", typicalQuantity: "5 kg", suggestedQuantities: [], reason: "" },
          ],
        },
      })
    );
    await openApp(page);
    await openCatalog(page);
    await page.getByRole("button", { name: "AI help" }).click();
    await page.getByRole("button", { name: "Find mistakes in the catalog" }).click();
    const review = page.getByTestId("ai-review");
    await expect(review.getByRole("listitem")).toHaveCount(2);
    await review.getByRole("checkbox").nth(1).uncheck();
    await review.getByRole("button", { name: "Save 1 item" }).click();
    await expect(row(page, "Kolam Rice")).toBeVisible();
    await expect(row(page, "Whole Wheat")).toHaveCount(0);
  });

  test("a failure is explained and changes nothing", async ({ page }) => {
    await openApp(page);
    await openCatalog(page);
    await page.getByTestId("add-custom-item").click();
    await page.getByLabel("English name").fill("Tofu");
    await page.getByRole("button", { name: "Fill the rest with AI" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Gemini API key" })).toBeVisible();
    await expect(page.getByLabel("English name")).toHaveValue("Tofu");
  });
});

test("nothing scrolls sideways", async ({ page }) => {
  await openApp(page);
  const overflow = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  expect(await overflow()).toBeLessThanOrEqual(0);
  await openCatalog(page);
  expect(await overflow()).toBeLessThanOrEqual(0);
});
