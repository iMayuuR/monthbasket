import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { after, before, test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { AREAS } from "../functions/app/areas.ts";
import { startStandIns } from "./stand-ins.mjs";

/** Runs against the local copy of Supabase (see ../README.md). Never against the live one. */
const local = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const URL_ = local.API_URL;
assert.match(URL_, /127\.0\.0\.1|localhost/);

async function call(path, { token, key = local.ANON_KEY, method = "POST", body, headers } = {}) {
  const response = await fetch(URL_ + path, {
    method,
    headers: { apikey: key, Authorization: `Bearer ${token ?? key}`, "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : null };
}

const server = (path, options) => call(path, { key: local.SERVICE_ROLE_KEY, ...options });
/** A new network address each time, unless the test is about one address. */
const address = () => `10.${[0, 0, 0].map(() => Math.floor(Math.random() * 250)).join(".")}`;
const app = (path, body, token, from = address()) => call(`/functions/v1/app/${path}`, { body, token, headers: { "x-forwarded-for": from } });

class Phone {
  constructor(login) { Object.assign(this, login); }
  static async from(made) {
    assert.equal(made.status, 200, JSON.stringify(made.body));
    const { body } = await call("/auth/v1/token?grant_type=password", { body: made.body });
    return new Phone({ token: body.access_token, id: body.user.id, login: made.body });
  }
  static start = async (family, name) => Phone.from(await app("start", { family, name }));
  static join = async (code, name) => Phone.from(await app("join", { code, name }));
  rpc = (name, body = {}) => call(`/rest/v1/rpc/${name}`, { token: this.token, body });
  rest = (path, options) => call(`/rest/v1/${path}`, { token: this.token, method: "GET", ...options });
  app = (path, body) => app(path, body, this.token);
  sync = async (changes = {}, known = {}) => {
    const { status, body } = await this.rpc("app_sync", { changes, known, device: this.id });
    assert.equal(status, 200, JSON.stringify(body));
    return body;
  };
}

const entry = (id, fields = {}) => ({ id, name: `Item ${id}`, marathiName: `वस्तू ${id}`, checked: false, addedAt: new Date(id).toISOString(), ...fields });
const adding = (...items) => Object.fromEntries(items.map((item) => [item.id, { full: item, set: {} }]));

let standIns;
before(async () => { standIns = await startStandIns(); });
after(() => standIns.close());

test("the web app without login works as before, and reaches only its own family", async () => {
  const other = await Phone.start("Patil", "Asha");
  await other.sync({ months: { "2027-01": { items: adding(entry(1)) } } });
  for (const table of ["months", "prices", "catalog", "bills"]) {
    const rows = (await call(`/rest/v1/${table}?select=user_id`, { method: "GET" })).body;
    assert.ok(rows.every((row) => row.user_id === "default_user"), table);
  }
  const month = { user_id: "default_user", month_key: "2031-01", items: JSON.stringify([entry(5)]), budget: null };
  const save = async (path, body) => {
    const { status } = await call(`/rest/v1/${path}`, { body, headers: { Prefer: "resolution=merge-duplicates" } });
    assert.ok(status === 201 || status === 200, `${path}: ${status}`);
  };
  await save("months?on_conflict=user_id,month_key", [month]);
  await save("prices?on_conflict=user_id", { user_id: "default_user", prices: "{}" });
  await save("bills?on_conflict=user_id,id", [{ user_id: "default_user", id: "b1", month_key: "2031-01", data: {} }]);
  await save("catalog?on_conflict=user_id,item_id", [{ user_id: "default_user", item_id: 77, marathi_name: "अ", english_name: "A", category: "Other" }]);
  const id = (await other.sync()).family.id;
  assert.equal((await call("/rest/v1/months", { body: { ...month, user_id: id, month_key: "2031-02" } })).status, 401);
  for (const table of ["families", "family_members", "family_keys", "ai_usage", "market_prices"]) {
    assert.equal((await call(`/rest/v1/${table}?select=*`, { method: "GET" })).status, 401, table);
  }
});

test("the web app's family opens in the app with its code, and both see one list", async () => {
  const [{ invite_code }] = (await server("/rest/v1/families?id=eq.default_user&select=invite_code", { method: "GET" })).body;
  const mayur = await Phone.join(invite_code, "Mayur");
  const list = (await mayur.sync()).months["2031-01"];
  assert.equal(list.items[0].id, 5);
  await mayur.sync({ months: { "2031-01": { items: { 5: { full: list.items[0], set: { checked: true } } } } } });
  const [row] = (await call("/rest/v1/months?month_key=eq.2031-01&select=items", { method: "GET" })).body;
  assert.equal(JSON.parse(row.items)[0].checked, true);
  // The family stays when its last person leaves, because the web app uses it.
  await mayur.rpc("delete_my_account");
  assert.equal((await call("/rest/v1/months?month_key=eq.2031-01&select=items", { method: "GET" })).body.length, 1);
});

test("starting a family and joining it with the code", async () => {
  const head = await Phone.start("  Sharma  parivar ", "Ravi");
  const { family, members } = await head.sync();
  assert.equal(family.name, "Sharma parivar");
  assert.match(family.code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.deepEqual(members.map((m) => [m.name, m.owner, m.guest]), [["Ravi", true, true]]);

  const code = `${family.code.slice(0, 4)}-${family.code.slice(4)}`.toLowerCase();
  const son = await Phone.join(` ${code} `, "Om");
  assert.deepEqual((await son.sync()).members.map((m) => [m.name, m.owner]), [["Ravi", true], ["Om", false]]);

  assert.deepEqual((await app("join", { code: "AAAABBBB", name: "X" })).body, { error: "wrong_code" });
  assert.deepEqual((await app("join", { code, name: " " })).body, { error: "name_missing" });
  const { body: fresh } = await head.rpc("new_family_code");
  assert.notEqual(fresh, family.code);
  assert.deepEqual((await app("join", { code, name: "Late" })).body, { error: "wrong_code" });
  assert.equal((await son.rpc("new_family_code")).status, 403);
});

test("guessing codes and mass sign-ups are stopped", async () => {
  const from = address();
  for (let i = 0; i < 10; i++) await app("join", { code: `ZZZZZZZ${i % 8 + 2}`, name: "X" }, undefined, from);
  const blocked = await app("join", { code: "ZZZZZZZZ", name: "X" }, undefined, from);
  assert.deepEqual([blocked.status, blocked.body.error], [429, "too_many_tries"]);
  for (let i = 0; i < 5; i++) assert.equal((await app("start", { family: "F", name: "N" }, undefined, from)).status, 200);
  assert.equal((await app("start", { family: "F", name: "N" }, undefined, from)).status, 429);
});

test("families cannot see or change each other", async () => {
  const [a, b] = await Promise.all([Phone.start("A", "Anu"), Phone.start("B", "Bina")]);
  const { family: theirs } = await b.sync({ months: { "2027-01": { items: adding(entry(1)) } }, prices: { 1: 50 } });
  for (const path of [`months?user_id=eq.${theirs.id}`, `prices?user_id=eq.${theirs.id}`, `bills?user_id=eq.${theirs.id}`, `catalog?user_id=eq.${theirs.id}`,
    `families?id=eq.${theirs.id}`, `family_members?family_id=eq.${theirs.id}`, `family_keys?family_id=eq.${theirs.id}&select=hint`, "months?user_id=eq.default_user"]) {
    assert.deepEqual((await a.rest(path)).body, [], path);
  }
  assert.equal((await a.rest("months", { method: "POST", body: { user_id: theirs.id, month_key: "2027-02" } })).status, 403);
  assert.deepEqual((await a.rest(`months?user_id=eq.${theirs.id}`, { method: "PATCH", body: { items: "[]" }, headers: { Prefer: "return=representation" } })).body, []);
  // Nobody can put themselves in a family, or make themselves its owner.
  assert.equal((await a.rest("family_members", { method: "POST", body: { family_id: theirs.id, user_id: a.id } })).status, 403);
  const mine = (await a.sync()).family;
  const c = await Phone.join(mine.code, "Chetan");
  assert.equal((await c.rest(`family_members?user_id=eq.${c.id}`, { method: "PATCH", body: { role: "owner" } })).status, 403);
  assert.equal((await c.rest(`family_members?user_id=eq.${c.id}`, { method: "PATCH", body: { family_id: theirs.id } })).status, 403);
  assert.deepEqual((await c.rest(`families?id=eq.${mine.id}`, { method: "PATCH", body: { name: "Mine" }, headers: { Prefer: "return=representation" } })).body, []);
  assert.equal((await a.rest(`families?id=eq.${mine.id}`, { method: "PATCH", body: { invite_code: "AAAAAAAA" } })).status, 403);
  assert.equal((await a.rest(`families?id=eq.${mine.id}`, { method: "PATCH", body: { plan: "plus" } })).status, 403);
  assert.equal((await a.rest(`families?id=eq.${mine.id}`, { method: "PATCH", body: { name: "Anu's", pincode: "401404", currency: "AED" } })).status, 204);
  assert.deepEqual([(await c.sync()).family].map((f) => [f.name, f.pincode, f.currency]), [["Anu's", "401404", "AED"]]);
  assert.equal((await c.rest(`family_members?user_id=eq.${a.id}`, { method: "DELETE", headers: { Prefer: "return=representation" } })).body.length, 0);
  // The server's own functions are closed to people.
  for (const [name, body] of [["server_ai_grant", { person: b.id }], ["server_price_grant", { person: b.id }], ["server_add_guest", { fid: theirs.id, person: a.id, person_name: "x", person_avatar: 0 }],
    ["server_save_key", { person: b.id, key_kind: "ai", key_provider: "gemini", secret: "x" }], ["server_area_prices", { pin3: "401" }]]) {
    assert.equal((await a.rpc(name, body)).status, 403, name);
  }
});

test("two phones changing one list at the same moment lose nothing", async () => {
  const head = await Phone.start("Fast", "One");
  const other = await Phone.join((await head.sync()).family.code, "Two");
  const items = Array.from({ length: 30 }, (_, i) => entry(i + 1));
  await head.sync({ months: { "2027-01": { items: adding(...items) } } });
  await Promise.all(items.map((item, i) =>
    (i % 2 ? head : other).sync({ months: { "2027-01": { items: { [item.id]: { full: item, set: { checked: true } } } } } })));
  const { items: list } = (await head.sync()).months["2027-01"];
  assert.equal(list.length, 30);
  assert.ok(list.every((item) => item.checked));
  assert.deepEqual(list.map((item) => item.id), items.map((item) => item.id), "order is kept");
});

test("changes reach only what they name, and an edit beats a delete", async () => {
  const phone = await Phone.start("Merge", "One");
  const [salt, tea] = [entry(1, { price: 28, brand: "Tata" }), entry(2)];
  let state = await phone.sync({ months: { "2027-01": { items: adding(salt, tea), budget: 6000 } }, prices: { 1: 20, "market:kg:rice": 70 } });
  assert.equal(state.months["2027-01"].budget, 6000);
  const known = { months: { "2027-01": state.months["2027-01"].version }, prices: state.prices.version, catalog: state.catalog.version, bills: state.bills.version };
  const same = await phone.sync({}, known);
  assert.deepEqual([same.months["2027-01"], same.prices, same.catalog, same.bills], [known.months["2027-01"], known.prices, known.catalog, known.bills]);

  state = await phone.sync({
    months: { "2027-01": { items: { 1: { full: salt, set: { price: null, quantity: "2 kg" } }, 2: null, 3: null }, budget: null } },
    prices: { 1: null, 2: 45.5 },
    catalog: { 900500: { marathiName: "मेणबत्ती", englishName: "Candle", category: "Household", typicalQuantity: "1 packet" } },
    bills: { b1: { id: "b1", monthKey: "2027-01", store: "JioMart", date: "2027-01-02", total: 100, lines: [], createdAt: "" } },
  }, known);
  assert.deepEqual(state.months["2027-01"].items, [{ ...salt, price: undefined, quantity: "2 kg" }].map((item) => JSON.parse(JSON.stringify(item))));
  assert.equal(state.months["2027-01"].budget, null);
  assert.deepEqual(state.prices.value, { 2: 45.5, "market:kg:rice": 70 });
  assert.deepEqual(state.catalog.value[900500], { marathiName: "मेणबत्ती", englishName: "Candle", category: "Household", typicalQuantity: "1 packet", hidden: false });
  assert.equal(state.bills.value.b1.total, 100);

  // Tea was removed above. A tick that was made offline brings it back.
  state = await phone.sync({ months: { "2027-01": { items: { 2: { full: tea, set: { checked: true } } } } }, catalog: { 900500: null }, bills: { b1: null } });
  assert.deepEqual(state.months["2027-01"].items.map((item) => [item.id, item.checked]), [[1, false], [2, true]]);
  assert.deepEqual([state.catalog.value, state.bills.value], [{}, {}]);
  assert.equal((await phone.rpc("app_sync", { changes: { months: { "2027-13": {} } } })).status, 400);
});

test("the family's AI key works for everyone in it, and nobody can read it", async () => {
  const head = await Phone.start("Keys", "Head");
  const member = await Phone.join((await head.sync()).family.code, "Member");
  const key = `good-gemini-key-${randomUUID()}`;
  assert.deepEqual((await member.app("ai", { task: "describe", text: "candle" })).body, { error: "no_key" });
  assert.deepEqual((await member.app("key", { kind: "ai", provider: "gemini", key })).body, { error: "owner_only" });
  assert.deepEqual((await head.app("key", { kind: "ai", provider: "gemini", key: "bad-gemini-key-000" })).body, { error: "bad_key" });
  assert.deepEqual((await head.app("key", { kind: "ai", provider: "gemini", key })).body, { provider: "gemini", hint: key.slice(-4) });

  const answer = await member.app("ai", { task: "describe", text: "candle", language: "Marathi" });
  assert.deepEqual([answer.status, answer.body.name], [200, "मेणबत्त्या"]);
  const seen = JSON.stringify([(await member.sync()).keys, (await member.rest("family_keys?select=family_id,kind,provider,hint")).body]);
  assert.ok(seen.includes(key.slice(-4)) && !seen.includes(key));
  assert.equal((await head.rest("family_keys?select=secret_id")).status, 403);

  for (const provider of ["fastrouter", "openrouter", "openai"]) {
    assert.equal((await head.app("key", { kind: "ai", provider, key })).status, 200, provider);
    const bill = await member.app("ai", { task: "bill", items: ["Toor Dal | 2 kg"], files: [{ mimeType: "image/jpeg", base64: "/9j/" }] });
    assert.equal(bill.body.lines?.length, 5, provider);
  }
  assert.equal((await member.app("ai", { task: "bill", files: [{ mimeType: "text/html", base64: "" }] })).body.error, "bad_file");
  assert.equal((await app("ai", { task: "describe", text: "x" })).status, 401);
  await member.rest("family_keys?kind=eq.ai", { method: "DELETE" });
  assert.equal((await member.sync()).keys.ai.provider, "openai", "only the owner removes a key");
  await head.rest("family_keys?kind=eq.ai", { method: "DELETE" });
  assert.deepEqual((await member.sync()).keys, {});
});

test("MonthBasket's own AI can be turned on for families without a key, up to a limit", async () => {
  const setAi = (value) => server("/rest/v1/app_config?key=eq.platform_ai", { method: "PATCH", body: { value } });
  const phone = await Phone.start("Free", "Head");
  try {
    await setAi({ enabled: true, uses_per_month: 2 });
    assert.equal((await phone.sync()).free_ai, 2);
    assert.equal((await phone.app("ai", { task: "plan", text: "FAIL" })).body.error, "ai_failed");
    for (let i = 0; i < 2; i++) assert.equal((await phone.app("ai", { task: "plan", text: "Pav bhaji for 6" })).body.items.length, 4);
    assert.deepEqual((await phone.app("ai", { task: "plan", text: "More" })).body, { error: "limit" });
    assert.equal((await phone.sync()).free_ai, 0);
  } finally {
    await setAi({ enabled: false, uses_per_month: 10 });
  }
});

test("one click updates prices without AI, and families in an area share them", async () => {
  const areas = Object.keys(AREAS);
  const pincode = `${areas[Math.floor(Math.random() * areas.length)]}001`;
  await server(`/rest/v1/market_prices?region=eq.JioMart:${pincode.slice(0, 3)}`, { method: "DELETE" });
  const keys = ["kg:rice", "kg:toor-dal", "pack:bread", "kg:nothing-like-it"];
  const settle = async (phone) => phone.rest(`families?id=eq.${(await phone.sync()).family.id}`, { method: "PATCH", body: { pincode } });
  const head = await Phone.start("Prices", "Head");
  assert.deepEqual((await head.app("prices", { keys })).body, { error: "no_pincode" });
  await settle(head);
  assert.deepEqual((await head.app("prices", { keys })).body, { rates: {}, looked_up: 0, problem: "no_key" });
  assert.equal((await head.app("key", { kind: "prices", key: "bad-price-key-000" })).body.error, "bad_key");
  assert.equal((await head.app("key", { kind: "prices", key: "good-price-key-123" })).status, 200);

  const { body } = await head.app("prices", { keys });
  // 365/5 and 74 for kolam rice; basmati, rice flour and the gift pack do not count.
  assert.deepEqual([body.rates["kg:rice"].rate, body.rates["kg:toor-dal"].rate, body.rates["pack:bread"].rate], [73, 161, 42]);
  assert.equal(body.looked_up, 3);

  const before = standIns.calls.prices;
  const neighbour = await Phone.start("Neighbour", "N");
  await settle(neighbour);
  const shared = (await neighbour.app("prices", { keys })).body;
  assert.equal(shared.rates["kg:rice"].rate, 73);
  assert.equal(standIns.calls.prices, before, "a neighbour's prices come from the shared board");

  // Three families' bills beat the online price. Two are not enough, because that could show what one family paid.
  const bill = (rate) => ({ bills: { b: { id: "b", monthKey: "2027-01", lines: [{ itemKey: "rice", per: "kg", rate }] } } });
  await head.sync(bill(60));
  await neighbour.sync(bill(64));
  assert.equal((await head.app("prices", { keys })).body.rates["kg:rice"].source, "store");
  const third = await Phone.start("Third", "T");
  await settle(third);
  await third.sync(bill(62));
  assert.deepEqual((await third.app("prices", { keys })).body.rates["kg:rice"], { rate: 62, source: "families" });
});

test("leaving, removing and deleting", async () => {
  const head = await Phone.start("Leavers", "Head");
  const { family } = await head.sync({ months: { "2027-01": { items: adding(entry(1)) } }, prices: { 1: 5 } });
  const [second, third] = [await Phone.join(family.code, "Second"), await Phone.join(family.code, "Third")];
  await head.app("key", { kind: "ai", provider: "gemini", key: "good-gemini-key-to-forget" });
  assert.equal((await second.rpc("hand_over_family", { person: third.id })).status, 403);
  await head.rpc("hand_over_family", { person: third.id });
  assert.deepEqual((await head.sync()).members.map((m) => m.owner), [false, false, true]);
  // An owner who leaves is followed by the person who joined first.
  await third.rpc("delete_my_account");
  assert.deepEqual((await head.sync()).members.map((m) => [m.name, m.owner]), [["Head", true], ["Second", false]]);
  await head.rest(`family_members?user_id=eq.${second.id}`, { method: "DELETE" });
  assert.deepEqual(await second.sync(), { family: null });
  await head.rpc("delete_my_account");
  for (const path of [`families?id=eq.${family.id}`, `months?user_id=eq.${family.id}`, `prices?user_id=eq.${family.id}`, `family_keys?family_id=eq.${family.id}`]) {
    assert.deepEqual((await server(`/rest/v1/${path}`, { method: "GET" })).body, [], path);
  }
});

test("a guest keeps their place after signing in with an email", async () => {
  const guest = await Phone.start("Movers", "Guest");
  await guest.sync({ months: { "2027-01": { items: adding(entry(1)) } } });
  const { body: code } = await guest.rpc("make_move_code");
  const email = { email: `${randomUUID()}@example.com`, password: "a-long-password" };
  const { body: made } = await call("/auth/v1/signup", { body: email });
  const account = new Phone({ token: made.access_token, id: made.user.id });
  assert.deepEqual((await account.rpc("use_move_code", { code: "0".repeat(48) })).body, { error: "wrong_code" });
  assert.deepEqual((await account.rpc("use_move_code", { code })).body, {});
  const state = await account.sync();
  assert.deepEqual(state.members, [{ id: account.id, name: "Guest", avatar: 0, owner: true, guest: false }]);
  assert.equal(state.months["2027-01"].items.length, 1);
  assert.equal((await call("/auth/v1/token?grant_type=password", { body: guest.login })).status, 400, "the guest account is gone");

  const signedIn = await Phone.start("Second home", "Other");
  assert.deepEqual((await account.rpc("enter_family", { code: (await signedIn.sync()).family.code, person_name: "G" })).body, { error: "already_in_family" });
});

test("a change reaches the family's other phones at once, and no one else's", async () => {
  const head = await Phone.start("Live", "Head");
  const { family } = await head.sync();
  const [member, stranger] = [await Phone.join(family.code, "Member"), await Phone.start("Stranger", "S")];
  const listen = async (phone) => {
    const client = createClient(URL_, local.ANON_KEY, { auth: { persistSession: false } });
    await client.realtime.setAuth(phone.token);
    const heard = [];
    const channel = client.channel(`family:${family.id}`, { config: { private: true, presence: { key: phone.id } } });
    channel.on("broadcast", { event: "changed" }, ({ payload }) => heard.push(payload.device));
    channel.on("presence", { event: "sync" }, () => {});
    const status = await new Promise((resolve) => channel.subscribe((s) => s !== "CLOSED" && resolve(s)));
    return { heard, status, channel, close: () => client.removeAllChannels() };
  };
  const until = async (done) => { for (let i = 0; i < 50 && !done(); i++) await new Promise((resolve) => setTimeout(resolve, 100)); };
  const [theirs, strangers] = await Promise.all([listen(member), listen(stranger)]);
  assert.equal(theirs.status, "SUBSCRIBED");
  assert.equal(strangers.status, "CHANNEL_ERROR");
  await head.sync({ months: { "2027-01": { items: adding(entry(1)) } } });
  await until(() => theirs.heard.length);
  assert.ok(theirs.heard.includes(head.id));
  assert.deepEqual(strangers.heard, []);

  // Who is in the shop right now. Nobody can send other news by themselves.
  const shopper = await listen(head);
  await shopper.channel.track({ shopping: "2027-01" });
  await until(() => theirs.channel.presenceState()[head.id]);
  assert.equal(theirs.channel.presenceState()[head.id]?.[0].shopping, "2027-01");
  theirs.heard.length = 0;
  await shopper.channel.send({ type: "broadcast", event: "changed", payload: { device: "fake" } });
  await new Promise((resolve) => setTimeout(resolve, 1000));
  assert.deepEqual(theirs.heard, []);
  await Promise.all([theirs.close(), strangers.close(), shopper.close()]);
});
