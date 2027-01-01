import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

/**
 * Writes lib/core/catalog_data.dart from the web app's price book and built-in items, so that both apps
 * always know the same things. Run it after changing either of them:
 *
 *   node tool/catalog.mjs
 */

const mobile = join(import.meta.dirname, "..");
const require = createRequire(join(mobile, "../package.json"));
const ts = require("typescript");

async function load(file) {
  const source = readFileSync(join(mobile, "../lib", file), "utf8");
  const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } });
  return import(`data:text/javascript,${encodeURIComponent(outputText)}`);
}

const { BOOK, categoryPrice } = await load("pricing/price-book.ts");
const { BASE_GROCERY_ITEMS } = await load("base-items.ts");
const { CATEGORIES } = await load("categories.ts");

const text = (value) => `'${value.replace(/['\\$]/g, "\\$&")}'`;
const numbers = (entry) => ["perBase", "perPack", "pack", "perSack"].filter((k) => entry[k] !== undefined).map((k) => `${k}: ${entry[k]}`).join(", ");

const missing = BOOK.filter(({ key }) => !existsSync(join(mobile, `assets/art/${key}.svg`))).map(({ key }) => key);
if (missing.length) console.warn(`No picture for: ${missing.join(", ")}`);

writeFileSync(join(mobile, "lib/core/catalog_data.dart"), `// Written by tool/catalog.mjs from the web app's lib/. Change it there.

import 'catalog.dart';
import 'price_book.dart';

const priceBook = <BookEntry>[
${BOOK.map((e) => `  BookEntry(${text(e.key)}, UnitPrice(${numbers(e)}), ${text(e.aliases.join("|"))}),`).join("\n")}
];

/// Rough guesses for things the book has never heard of.
const categoryPrices = <String, UnitPrice>{
${CATEGORIES.map((c) => `  ${text(c)}: UnitPrice(${numbers(categoryPrice(c))}),`).join("\n")}
};

const baseItems = <BaseItem>[
${BASE_GROCERY_ITEMS.map((i) => `  BaseItem(${i.id}, ${text(i.marathiName)}, ${text(i.englishName)}, ${text(i.category)}, ${text(i.typicalQuantity)}),`).join("\n")}
];
`);
console.log(`${BOOK.length} price book entries, ${BASE_GROCERY_ITEMS.length} items`);
