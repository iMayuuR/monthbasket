import { BrowserContext, expect, Page, test as base } from "@playwright/test";
import { monthKey } from "@/lib/months";

/** The date in every test, early enough in the month that the next list is not open yet. */
export const TODAY = new Date(2026, 11, 10, 12);

type Row = Record<string, any>;

export const FAMILY = "default_user";
export const INVITE_CODE = "TESTC0DE";
export const ME = { id: "00000000-0000-4000-8000-000000000001", email: "mayur@example.com", name: "Mayur" };

const user = (who: { id: string; email: string; name?: string }) => ({
  id: who.id,
  aud: "authenticated",
  role: "authenticated",
  email: who.email,
  email_confirmed_at: "2026-12-01T00:00:00Z",
  user_metadata: { name: who.name ?? "" },
  app_metadata: { provider: "email" },
  identities: [{ id: who.id }],
  created_at: "2026-12-01T00:00:00Z",
});

/** A session like the one Supabase saves after a sign in. The token names the person. */
export const sessionFor = (who: { id: string; email: string; name?: string }) => ({
  access_token: `token-${who.id}`,
  refresh_token: `refresh-${who.id}`,
  token_type: "bearer",
  expires_in: 3600 * 24 * 365,
  expires_at: Math.floor(TODAY.getTime() / 1000) + 3600 * 24 * 365,
  user: user(who),
});

/**
 * A small stand-in for Supabase, shared by every device that connects to it: its login, and its
 * REST API with the row rules of the real database, so a person only reaches their own family's rows.
 */
export class FakeCloud {
  tables: Record<string, Row[]> = {
    months: [], prices: [], catalog: [], bills: [],
    families: [{ id: FAMILY, name: "Our family", invite_code: INVITE_CODE }],
    family_members: [],
  };
  /** Accounts by email. */
  accounts: Record<string, { id: string; email: string; name: string; password: string }> = {};
  writes = 0;
  failing = false;

  /** Adds an account that is already in the family. */
  addMember(who = ME, role: "owner" | "member" = "owner") {
    this.accounts[who.email] = { ...who, password: "secret-password" };
    if (!this.tables.family_members.some((m) => m.user_id === who.id)) {
      this.tables.family_members.push({ family_id: FAMILY, user_id: who.id, role, display_name: who.name, joined_at: new Date().toISOString() });
    }
  }

  private familyOf(userId?: string) {
    return this.tables.family_members.find((m) => m.user_id === userId)?.family_id;
  }

  async connect(context: BrowserContext) {
    (context as any).__cloud = this;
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

      const token = (await request.headerValue("authorization"))?.replace(/^Bearer /, "") ?? "";
      const userId = token.startsWith("token-") ? token.slice(6) : undefined;
      const account = Object.values(this.accounts).find((a) => a.id === userId);

      if (url.pathname.startsWith("/auth/v1/")) {
        const body = request.postDataJSON?.() ?? {};
        const fail = (msg: string, status = 400) =>
          route.fulfill({ status, headers, json: { code: status, error_code: "invalid_credentials", msg, message: msg } });
        if (table === "token") {
          const found =
            url.searchParams.get("grant_type") === "refresh_token"
              ? Object.values(this.accounts).find((a) => `refresh-${a.id}` === body.refresh_token)
              : this.accounts[String(body.email).toLowerCase()];
          if (!found || (body.password !== undefined && found.password !== body.password)) {
            return fail("Invalid login credentials");
          }
          return route.fulfill({ headers, json: sessionFor(found) });
        }
        if (table === "signup") {
          const email = String(body.email).toLowerCase();
          if (this.accounts[email]) return route.fulfill({ headers, json: { ...user(this.accounts[email]), identities: [] } });
          const made = { id: `00000000-0000-4000-8000-${String(Object.keys(this.accounts).length + 10).padStart(12, "0")}`, email, name: body.data?.name ?? "", password: body.password };
          this.accounts[email] = made;
          return route.fulfill({ headers, json: sessionFor(made) });
        }
        if (table === "user") return account ? route.fulfill({ headers, json: user(account) }) : fail("invalid JWT", 401);
        if (table === "logout") return route.fulfill({ status: 204, headers });
        return fail("not in the fake", 404);
      }

      // Row rules: no rows at all for anyone who is not signed in.
      if (!account) return route.fulfill({ status: 401, headers, json: { message: "permission denied" } });
      const family = this.familyOf(account.id);

      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        const body = request.postDataJSON() ?? {};
        if (table === "join_family") {
          const code = String(body.code ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
          const found = this.tables.families.find((f) => f.invite_code === code);
          if (!found) return route.fulfill({ status: 400, headers, json: { message: "That family code is not right" } });
          if (!family) {
            const owner = this.tables.family_members.some((m) => m.family_id === found.id && m.role === "owner");
            this.tables.family_members.push({ family_id: found.id, user_id: account.id, role: owner ? "member" : "owner", display_name: body.display_name, joined_at: new Date().toISOString() });
          }
          return route.fulfill({ headers, json: found });
        }
        if (table === "create_family") {
          if (family) return route.fulfill({ status: 400, headers, json: { message: "You are already in a family" } });
          const made = { id: `family-${this.tables.families.length}`, name: body.family_name, invite_code: "NEWF4MLY" };
          this.tables.families.push(made);
          this.tables.family_members.push({ family_id: made.id, user_id: account.id, role: "owner", display_name: body.display_name, joined_at: new Date().toISOString() });
          return route.fulfill({ headers, json: made });
        }
        return route.fulfill({ status: 404, headers, json: { message: "no such function" } });
      }

      const mine = (row: Row) =>
        table === "family_members" ? row.family_id === family : table === "families" ? row.id === family : row.user_id === family;
      const matches = (row: Row) =>
        mine(row) &&
        [...url.searchParams].every(([column, filter]) => {
          if (["select", "on_conflict", "columns", "order"].includes(column)) return true;
          const [, op, value] = filter.match(/^(eq|in|is)\.(.*)$/)!;
          if (op === "is") return row[column] == null;
          if (op === "eq") return String(row[column]) === value;
          return value.slice(1, -1).split(",").map((v) => v.replace(/"/g, "")).includes(String(row[column]));
        });

      if (request.method() === "GET") {
        let rows = this.tables[table].filter(matches);
        if (table === "family_members") {
          rows = rows.map((row) => ({ ...row, families: this.tables.families.find((f) => f.id === row.family_id) }));
        }
        const single = (await request.headerValue("accept"))?.includes("vnd.pgrst.object");
        if (single) {
          return rows.length ? route.fulfill({ headers, json: rows[0] }) : route.fulfill({ status: 406, headers, json: { code: "PGRST116", message: "no rows" } });
        }
        return route.fulfill({ headers, json: rows });
      }
      this.writes++;
      if (request.method() === "DELETE") {
        this.tables[table] = this.tables[table].filter((row) => !matches(row));
        return route.fulfill({ status: 204, headers });
      }
      const keys = url.searchParams.get("on_conflict")!.split(",");
      const rows = [request.postDataJSON()].flat();
      if (rows.some((row) => row.user_id !== family)) {
        return route.fulfill({ status: 403, headers, json: { message: "new row violates row-level security policy" } });
      }
      for (const row of rows) {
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

/** Supabase keeps the session under this key, named after the first part of the cloud's address. */
export const SESSION_KEY = "sb-cloud-auth-token";

/**
 * Opens the app past the login and role screens, signed in as a family member,
 * with `storage` already saved on the device.
 */
export async function openApp(page: Page, storage: Record<string, unknown> = {}, role: "maker" | "shopper" = "maker") {
  const cloud: FakeCloud | undefined = (page.context() as any).__cloud;
  cloud?.addMember();
  await page.addInitScript((entries) => {
    if (sessionStorage.getItem("seeded")) return;
    sessionStorage.setItem("seeded", "yes");
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem("monthbasket_data_owner", "default_user");
  }, {
    monthbasket_role: role,
    [SESSION_KEY]: sessionFor(ME),
    // This phone has opened the family's list before, so it opens even when the cloud is down.
    monthbasket_family: { userId: ME.id, id: FAMILY, name: "Our family", inviteCode: INVITE_CODE, role: "owner" },
    ...storage,
  });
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
