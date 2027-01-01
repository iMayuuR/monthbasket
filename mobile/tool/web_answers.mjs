import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";

/**
 * Writes test/web_answers.json: what the web app's own code answers to many quantities, names and bills.
 * The app's tests compare its Dart code with them, so that both apps always show the same price.
 *
 *   node tool/web_answers.mjs
 */

const web = join(import.meta.dirname, "../..");
const ts = createRequire(join(web, "package.json"))("typescript");

const urls = new Map();
/** A TypeScript file and everything it imports, as data: URLs that Node can load. */
function url(file) {
  if (!urls.has(file)) {
    const { outputText } = ts.transpileModule(readFileSync(file, "utf8"), { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
    const code = outputText.replace(/from "([^"]+)"/g, (_, path) => `from "${url(`${path.startsWith("@/") ? join(web, path.slice(2)) : resolve(dirname(file), path)}.ts`)}"`);
    urls.set(file, `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`);
  }
  return urls.get(file);
}
const load = (path) => import(url(join(web, path)));

const { readQuantity, tidyQuantity, packSizeFromName } = await load("lib/pricing/quantity.ts");
const { priceKey, normalizeName } = await load("lib/pricing/price-book.ts");
const { estimateItem, learnPrices, looksWrong } = await load("lib/pricing/bills.ts");
const { BASE_GROCERY_ITEMS } = await load("lib/base-items.ts");

const quantities = ["500 gm", "2 x 500 g", "अर्धा", "अर्धा - 2", "अर्धा किलो", "पाव", "पाव किलो", "2 पाव", "1/2 kg", "२ किलो", "1.5kg", "5 + 2 kg", "1 लिटर", "500ml",
  "1 dozen", "3 packet", "4", "1½ kg", "¼ kg", "1 box", "1 गोण", "गोण", "१ गोणी", "1 Gon", "250 लिटर", "५०० kg", "2 x 200 litre", "1,500 gm", "दीड किलो", "थोडे", "", "1 kg 500 gm",
  "2 bottles", "0.5 litre", "1.250 kg", "half kg", "2 dozen", "100 pieces", "12 x 1 kg", "3/4 kg", "1 सेर", "एक", "- 3 -"];
const names = [["", "Coconut Oil"], ["", "Milk Powder"], ["", "Milk Biscuits"], ["", "FORTUNE BESAN 500G"], ["", "Moong Dal"], ["", "Dragon Scale"], ["तुरडाळ", ""], ["मूगडाळ", "x"],
  ["डेढ़ दाल", ""], ["कोलगेट", "Toothpaste"], ["गोडा मसाला", ""], ["साखर", "Salt"], ["काही नवीन", "Something New"], ["", "TATA TEA GOLD 250G"], ["", "Maggi Noodles 4 pack"]];
const bills = [
  { id: "a", date: "2026-10-04", lines: [["sugar", "2 x 1 kg", 110], ["toor-dal", "1", 160], ["bath-soap", "4 x 125 g", 180], ["rice", "1 गोण", 1750], ["name:dragon scale", "200 gm", 90]] },
  { id: "b", date: "2026-12-02", lines: [["sugar", "5 kg", 290], ["oil", "5 litre", 905], ["eggs", "1 dozen", 84], ["bath-soap", "3", 126], ["atta", "10 kg", 455], ["wheat", "5 kg", 210]] },
  { id: "c", date: "2026-11-03", lines: [["sugar", "1 kg", 56], ["oil", "1 litre", 190], ["tea", "250 gm", 140], ["tea", "1 packet", 139], ["junk", "0 kg", 10]] },
].map((bill) => ({ ...bill, lines: bill.lines.map(([itemKey, quantity, amount]) => ({ itemKey, quantity, amount })) }));
const saved = { "1": 44, "1:sack": 1800, "900054": 0.2, "market:kg:toor-dal": 174, "market:pack:eggs": 8.5, "market:kg:rice": 77, "market:kg:jowar": 79 };

const contexts = { none: { learned: {}, typed: {} }, bills: { learned: learnPrices(bills), typed: {} }, all: { learned: learnPrices(bills), typed: saved } };
const entries = [
  ...BASE_GROCERY_ITEMS.flatMap((i) => [i.typicalQuantity, "2", "750 gm"].map((quantity) => ({ catalogItemId: i.id, marathiName: i.marathiName, name: i.englishName, category: i.category, quantity }))),
  { marathiName: "तांदूळ", name: "Rice", category: "Grains", quantity: "2 गोण" }, { name: "Dragon Scale", category: "Spices", quantity: "200 gm" }, { name: "Dragon Scale", category: "Nowhere" },
  { name: "Sugar", quantity: "2 kg", price: 45 }, { name: "Dettol", marathiName: "डेटॉल", category: "Personal Care", quantity: "250 ml", price: 0.3 }, { name: "Bath Mat", category: "Household", quantity: "1 गोण" },
];
const round = (value) => value === undefined ? null : Math.round(value * 1e6) / 1e6;

writeFileSync(join(web, "mobile/test/web_answers.json"), JSON.stringify({
  quantities: quantities.map((text) => { const q = readQuantity(text); return [text, q ? [q.unit, round(q.amount), round(q.packs)] : null, tidyQuantity(text)]; }),
  packSizes: ["TOOR DAL 1KG", "MEDIMIX 125G SOAP", "VIM BAR", "OIL 5 LTR", "Milk 500ml x2"].map((name) => [name, packSizeFromName(name) ?? null]),
  keys: [...names, ...BASE_GROCERY_ITEMS.map((i) => [i.marathiName, i.englishName])].map(([marathiName, name]) => [marathiName, name, priceKey({ marathiName, name }), normalizeName(marathiName || name)]),
  bills, saved,
  estimates: entries.map((entry) => [entry, Object.fromEntries(Object.entries(contexts).map(([name, context]) => { const e = estimateItem(entry, context); return [name, [round(e.total), round(e.rate), e.unit, e.source]]; }))]),
  looksWrong: [["SUGAR", "1 kg", 50], ["SUGAR", "1 kg", 500], ["SUGAR", "1", 5], ["XYZ", "1", 5]].map(([name, quantity, amount]) => [name, quantity, amount, looksWrong({ name, quantity, amount })]),
}).replaceAll("],[", "],\n[") + "\n");
