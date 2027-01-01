import { CATEGORIES } from "../../../lib/categories.ts";
import { ask, Question } from "./providers.ts";
import { AppError, clean, env, rpc } from "./server.ts";

/** The four things the app asks AI for. Nothing an AI answers is saved before a person has seen it. */

const STRING = { type: "STRING" };
const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
/** A long bill takes a while to read. */
const TIME_LIMIT = 90_000;

const object = (properties: Record<string, object>) => ({
  type: "OBJECT", properties, required: Object.keys(properties),
});
const list = (items: object) => ({ type: "ARRAY", items });

const ITEM_RULES = `
- category: exactly one of ${CATEGORIES.join(", ")}.
  Flours, rice, poha and rava are Grains. Dals and whole pulses are Pulses. Sugar and salt are Spices. Ghee and eggs are Dairy.
  Nuts, pickle and biscuits are Snacks. Bathing soap is Personal Care; soap for clothes or dishes is Household.
- quantity: a number and a unit, such as "500 gm", "2 kg", "1 litre", "3 packets", "1 dozen".
  Units: gm, kg, ml, litre, piece, pieces, packet, packets, bottle, bottles, box, bunch, dozen, गोण (a sack).
  Write digits as 0-9 and turn words such as "अर्धा" or "पाव" into "500 gm" or "250 gm".`;

const ENTRIES = object({
  items: list(object({
    name: { ...STRING, description: "Everyday name in the language of the list" },
    englishName: { ...STRING, description: "Short everyday English name without pack size" },
    category: { type: "STRING", enum: [...CATEGORIES] },
    quantity: { ...STRING, description: "Empty if none is given" },
    number: { type: "INTEGER", description: "Number of the same product in the catalog, 0 if none" },
    sure: { type: "BOOLEAN", description: "False when the word was hard to read" },
  })),
});

const BILL = object({
  isBill: { type: "BOOLEAN" },
  store: STRING,
  date: { ...STRING, description: "YYYY-MM-DD, empty if not printed" },
  total: { type: "NUMBER", description: "Final amount paid" },
  lines: list(object({
    name: STRING,
    packs: { type: "NUMBER", description: "Number of packs; 1 for loose weighed goods" },
    size: { ...STRING, description: "Size of one pack or the weighed amount: '500 gm', '1 litre'. Empty if unknown" },
    amount: { type: "NUMBER", description: "Paid for the whole line" },
    listNumber: { type: "INTEGER", description: "Number of the matching shopping list entry, 0 if none" },
  })),
});

const numbered = (value: unknown, max: number) =>
  (Array.isArray(value) ? value : []).slice(0, max).map((line, i) => `${i + 1}. ${clean(line, 120)}`).join("\n") || "(empty)";

function readFiles(value: unknown): Question["files"] {
  const files = Array.isArray(value) ? value : [];
  if (files.length > 10 || !files.every((f) => FILE_TYPES.includes(f?.mimeType) && typeof f?.base64 === "string")) {
    throw new AppError("bad_file");
  }
  return files.map(({ mimeType, base64 }) => ({ mimeType, base64 }));
}

function question(body: any): Question {
  const files = readFiles(body.files);
  const language = clean(body.language, 40) || "English";

  switch (body.task) {
    case "bill":
      if (!files?.length) throw new AppError("bad_file");
      return {
        files,
        schema: BILL,
        prompt: `Read this grocery bill. It is usually from an Indian shop such as Reliance Smart, JioMart, DMart or a kirana store.
Several files are pages or parts of the same bill: list a product that shows in two overlapping photos once.

Rules:
- One entry per purchased product, in printed order. Skip subtotals, GST rows, savings, loyalty points, round-off and payment rows.
- "amount" is what was paid for that line after its own discount, not the MRP and not the unit price.
- "total" is the final payable amount after all discounts.
- Copy numbers exactly as printed. Never invent a product or a price you cannot read.
- Dates on Indian bills are day first (DD/MM/YYYY).
- If this is not a shopping bill, set isBill to false and return no lines.

Match each product to the family's shopping list below. The list has everyday names, the bill has brand names: "TATA SALT 1KG" is Salt, "WHEEL PWD" is Wheel detergent powder. Match only the same kind of product.

Shopping list:
${numbered(body.items, 300)}`,
      };

    case "list": {
      const text = String(body.text ?? "").trim().slice(0, 6000);
      if (!files?.length && !text) throw new AppError("bad_file");
      return {
        files,
        schema: ENTRIES,
        prompt: `Read this shopping list of a household. It may be handwritten or typed, in any Indian language, English or a mix, and may use Devanagari digits.

Rules:
- One entry per product, in the order of the list. Skip headings, dates, page numbers and anything crossed out.
- name: as written, with clear spelling slips corrected, without the quantity.${ITEM_RULES}
- If a word is hard to read, give your best reading and set sure to false. Never add a product that is not on the list.

Match each entry to the catalog below when it is the same product, and give its number.
${text ? `\nThe list:\n${text}\n` : ""}
Catalog:
${numbered(body.catalog, 500)}`,
      };
    }

    case "plan": {
      const wish = clean(body.text, 300);
      if (!wish) throw new AppError("name_missing");
      return {
        schema: ENTRIES,
        prompt: `A family asks for a shopping list for: ${JSON.stringify(wish)}.
List only the groceries to buy for it, at most 30, with amounts that suit the number of people (4 if not said).

Rules:
- name: the everyday name in ${language}.${ITEM_RULES}
- sure: always true.
- If this has nothing to do with food or a household, return no items.

Use the same product from the catalog below when there is one, and give its number.

Catalog:
${numbered(body.catalog, 500)}`,
      };
    }

    case "describe": {
      const name = clean(body.text);
      if (!name) throw new AppError("name_missing");
      return {
        schema: object({
          name: { ...STRING, description: `Everyday name in ${language}` },
          englishName: STRING,
          category: { type: "STRING", enum: [...CATEGORIES] },
          quantity: STRING,
        }),
        prompt: `Describe this household shopping item: ${JSON.stringify(name)}. The name may be in any language, in English letters, or misspelled.

- name: its everyday name in ${language}, in that language's own script. Write brand names in that script too.
- englishName: short everyday English name used in Indian stores, without pack size.${ITEM_RULES}
  Here it is what a family of four buys for a month.`,
      };
    }
  }
  throw new AppError("not_found", 404);
}

export async function useAi(user: string, body: any) {
  const asked = question(body);
  const grant = await rpc("ai_grant", { person: user });
  if (grant.error) throw new AppError(grant.error, grant.error === "limit" ? 429 : 400);

  const own = grant.source === "own";
  // MonthBasket's own AI: one key for every family that has none. See "platform_ai" in app_config.
  const provider = own ? grant.provider : env("PLATFORM_AI_PROVIDER") || "gemini";
  const key = own ? grant.key : env("PLATFORM_AI_KEY");
  if (!key) throw new AppError("no_key");

  const answer = await ask(provider, key, asked, Date.now() + TIME_LIMIT, own ? "" : env("PLATFORM_AI_MODEL"));
  // Only answers count, so a failure never uses up a family's share.
  await rpc("ai_used", { fid: grant.family, ai_source: grant.source });
  return answer;
}
