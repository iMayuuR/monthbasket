import { BrowserContext, expect, Page, test as base } from "@playwright/test";
import { monthKey } from "@/lib/months";

/** The date in every test, early enough in the month that the next list is not open yet. */
export const TODAY = new Date(2026, 11, 10, 12);

type Row = Record<string, any>;

/** A small stand-in for the Supabase REST API, shared by every device that connects to it. */
export class FakeCloud {
  tables: Record<string, Row[]> = { months: [], prices: [], catalog: [], bills: [] };
  writes = 0;
  failing = false;

  async connect(context: BrowserContext) {
    await context.clock.setFixedTime(TODAY);
    await context.route("http://cloud.test/**", async (route) => {
      const request = route.request();
      const url = new URL(request.url());
      const table = url.pathname.split("/").pop()!;
      const headers = {
        "access-control-allow-origin": "*",
        "access-control-allow-headers": "*",
        "access-control-allow-methods": "*",
      };
      if (request.method() === "OPTIONS") return route.fulfill({ status: 200, headers });
      if (this.failing) return route.fulfill({ status: 500, headers, json: { message: "cloud is down" } });

      const matches = (row: Row) =>
        [...url.searchParams].every(([column, filter]) => {
          if (["select", "on_conflict", "columns"].includes(column)) return true;
          const [, op, value] = filter.match(/^(eq|in|is)\.(.*)$/)!;
          if (op === "is") return row[column] == null;
          if (op === "eq") return String(row[column]) === value;
          return value.slice(1, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[column]));
        });

      if (request.method() === "GET") {
        return route.fulfill({ headers, json: this.tables[table].filter(matches) });
      }
      this.writes++;
      if (request.method() === "DELETE") {
        this.tables[table] = this.tables[table].filter((row) => !matches(row));
        return route.fulfill({ status: 204, headers });
      }
      const keys = url.searchParams.get("on_conflict")!.split(",");
      for (const row of [request.postDataJSON()].flat()) {
        const old = this.tables[table].find((other) => keys.every((key) => String(other[key]) === String(row[key])));
        if (old) Object.assign(old, row);
        else this.tables[table].push(row);
      }
      return route.fulfill({ status: 201, headers });
    });
  }

  items(month: string): Row[] {
    return JSON.parse(this.tables.months.find((row) => row.month_key === month)?.items ?? "[]");
  }
}

export const test = base.extend<{ cloud: FakeCloud }>({
  cloud: async ({}, use) => use(new FakeCloud()),
  context: async ({ context, cloud }, use) => {
    await cloud.connect(context);
    await use(context);
  },
});

export { expect };

/** Opens the app past the password and role screens, with `storage` already saved on the device. */
export async function openApp(page: Page, storage: Record<string, unknown> = {}, role: "maker" | "shopper" = "maker") {
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "yes");
    localStorage.setItem("monthbasket_auth", "true");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value));
  }, { monthbasket_role: role, ...storage });
  await page.goto("/");
  await expect(page.getByTestId(/^(maker|shopper)-view$/)).toBeVisible();
}

/** Changes role with the picture in the header. */
export async function switchRole(page: Page, name: "List Maker" | "Shopper") {
  await page.getByTestId("switch-role").click();
  await page.getByRole("button", { name }).click();
  await expect(page.getByTestId(/^(maker|shopper)-view$/)).toBeVisible();
}

export const openCatalog = (page: Page) => page.getByRole("button", { name: "Add items" }).first().click();

export const row = (page: Page, name: string) =>
  page.getByTestId("catalog").getByRole("listitem").filter({ hasText: name });

/** Items on the Shopper's screen, in the open tab. */
export const cards = (page: Page) => page.getByTestId("shopper-item");

export const entries = (page: Page) => page.getByTestId("monthly-item");

export const thisMonth = () => monthKey(TODAY);
