import { expect, FAMILY, INVITE_CODE, ME, openApp, SESSION_KEY, test, thisMonth } from "../fixtures";

const AAI = { email: "aai@example.com", password: "aai-password-1", name: "Aai" };

const signUp = async (page: import("@playwright/test").Page) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "New here" }).click();
  await page.getByLabel("Your name").fill(AAI.name);
  await page.getByLabel("Email").fill(AAI.email);
  await page.getByLabel("Password", { exact: true }).fill(AAI.password);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Join your family" })).toBeVisible();
};

test("nothing opens without signing in, and a wrong password is explained", async ({ page, cloud }) => {
  cloud.addMember();
  cloud.tables.months.push({ user_id: FAMILY, month_key: thisMonth(), items: JSON.stringify([]) });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByTestId(/^(maker|shopper)-view$/)).toHaveCount(0);

  await page.getByLabel("Email").fill(ME.email);
  await page.getByLabel("Password", { exact: true }).fill("wrong");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.locator("#login-error")).toHaveText("That email or password is not right.");

  await page.getByRole("button", { name: "Show password" }).click();
  await expect(page.getByLabel("Password", { exact: true })).toHaveAttribute("type", "text");
  await page.getByLabel("Password", { exact: true }).fill("secret-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "List Maker" }).click();
  await expect(page.getByTestId("maker-view")).toBeVisible();
});

test("a new family member joins with the family code and sees the family's list", async ({ page, cloud }) => {
  cloud.addMember();
  cloud.tables.months.push({
    user_id: FAMILY,
    month_key: thisMonth(),
    items: JSON.stringify([
      { id: 7, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" },
    ]),
  });
  await signUp(page);

  await page.getByLabel("Family code").fill("WRONG123");
  await page.getByRole("button", { name: "Join family" }).click();
  await expect(page.locator("#family-error")).toContainText("That family code is not right");

  await page.getByLabel("Family code").fill(`${INVITE_CODE.slice(0, 4).toLowerCase()} ${INVITE_CODE.slice(4)}`);
  await page.getByRole("button", { name: "Join family" }).click();
  await page.getByRole("button", { name: "Shopper" }).click();
  await expect(page.getByTestId("shopper-item")).toHaveCount(1);
  expect(cloud.tables.family_members.find((m) => m.display_name === "Aai")?.role).toBe("member");

  // The family's settings show the code to share and who is in the family.
  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByTestId("family-code")).toHaveText("TEST C0DE");
  const members = page.getByRole("list", { name: "Family members" });
  await expect(members.getByRole("listitem")).toHaveCount(2);
  await expect(members).toContainText("Aai (you)");
  await expect(page.getByRole("button", { name: "Make a new code" })).toHaveCount(0);
});

test("someone who starts their own family never sees another family's list", async ({ page, cloud }) => {
  cloud.addMember();
  cloud.tables.months.push({
    user_id: FAMILY,
    month_key: thisMonth(),
    items: JSON.stringify([
      { id: 7, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" },
    ]),
  });
  await signUp(page);
  await page.getByRole("button", { name: "Start a new family instead" }).click();
  await page.getByLabel("Family name").fill("Patil family");
  await page.getByRole("button", { name: "Start family" }).click();
  await page.getByRole("button", { name: "List Maker" }).click();
  await expect(page.getByTestId("empty-list")).toBeVisible();

  await page.getByRole("button", { name: "Settings" }).click();
  await expect(page.getByTestId("family-settings")).toContainText("Patil family");
  await expect(page.getByRole("button", { name: "Make a new code" })).toBeVisible();
});

test("signing out clears the list from the phone", async ({ page }) => {
  await openApp(page, {
    "grocery-monthly-lists": {
      [thisMonth()]: { items: [{ id: 1, marathiName: "साखर", name: "Sugar", category: "Pulses", quantity: "1 kg", checked: false, addedAt: "2026-12-01T00:00:00.000Z" }] },
    },
  });
  await expect(page.getByTestId("monthly-item")).toHaveCount(1);
  await page.getByRole("button", { name: "Settings" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  const left = await page.evaluate(() => Object.keys(localStorage).filter((key) => key !== "theme"));
  // Only an empty role is left, written as the role is forgotten.
  expect(left.filter((key) => key !== "monthbasket_role")).toEqual([]);
  expect(await page.evaluate(() => localStorage.getItem("monthbasket_role"))).toBe("null");
  expect(await page.evaluate((key) => localStorage.getItem(key), SESSION_KEY)).toBeNull();
});

test("a phone with lists from another family starts clean", async ({ page, cloud }) => {
  cloud.addMember();
  await page.addInitScript(() => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "yes");
    localStorage.setItem("monthbasket_data_owner", "family-of-someone-else");
    localStorage.setItem(
      "grocery-monthly-lists",
      JSON.stringify({ "2026-12": { items: [{ id: 1, marathiName: "X", name: "Secret", category: "Other", quantity: "1", checked: false, addedAt: "2026-12-01T00:00:00.000Z" }] } })
    );
  });
  await page.goto("/");
  await page.getByLabel("Email").fill(ME.email);
  await page.getByLabel("Password", { exact: true }).fill("secret-password");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "List Maker" }).click();
  await expect(page.getByTestId("empty-list")).toBeVisible();
  await page.waitForTimeout(1500);
  expect(cloud.tables.months.some((row) => row.items.includes("Secret"))).toBe(false);
});

test("the AI routes refuse anyone who is not signed in", async ({ request }) => {
  for (const path of ["/api/ai", "/api/price-check", "/api/bill-scan"]) {
    expect((await request.post(path, { data: {} })).status(), path).toBe(403);
    const faked = await request.post(path, { data: {}, headers: { Authorization: "Bearer made-up" } });
    expect(faked.status(), path).toBe(403);
  }
});

test("a signed-in phone that cannot reach the family says so and can try again", async ({ page, cloud }) => {
  cloud.addMember();
  await page.goto("/");
  await page.getByLabel("Email").fill(ME.email);
  await page.getByLabel("Password", { exact: true }).fill("secret-password");
  const down = "http://cloud.test/rest/v1/family_members**";
  await page.route(down, (route) => route.fulfill({ status: 500, json: { message: "cloud is down" } }));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Can't reach your family" })).toBeVisible();
  await page.unroute(down);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByTestId("role-screen")).toBeVisible();
});
