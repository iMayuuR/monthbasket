import { NextRequest, NextResponse } from "next/server";
import { requireFamilyMember } from "@/lib/server/family";
import { AiError, generateJson, hasServerAi } from "@/lib/server/ai";
import { CATEGORIES } from "@/lib/categories";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const CONTEXT = `You maintain the grocery catalog of a Marathi-speaking family in Maharashtra, India.
They shop at Reliance Fresh and JioMart. Every item has:
- marathiName: the everyday Marathi name in Devanagari. Brand names are written in Devanagari too (Vim Bar is "विम बार").
- englishName: the name used on JioMart, short, without pack size.
- category: exactly one of ${CATEGORIES.join(", ")}.
  Flours, poha and rava are Grains. Dals and whole pulses are Pulses. Sugar and salt are Spices.
  Ghee is Dairy. Nuts, pickle and biscuits are Snacks. Soap for bathing is Personal Care;
  soap for clothes or dishes is Household. Use Other only when nothing fits.
- typicalQuantity: what a family of four buys for a month, as a number and a unit.
  Units: gm, kg, ml, litre, piece, pieces, packet, packets, bottle, bottles, box, dozen, गोण.
  Rice is bought by the sack, so its typicalQuantity is "1 गोण". Never change that to kg.
- suggestedQuantities: 4 to 6 pack sizes that stores really sell, in the same format.
Names never contain a quantity.`;

const STRING = { type: "STRING" };
const FIELDS = {
  marathiName: STRING,
  englishName: STRING,
  category: { type: "STRING", enum: [...CATEGORIES] },
  typicalQuantity: STRING,
  suggestedQuantities: { type: "ARRAY", items: STRING },
};
const NEW_ITEM = { type: "OBJECT", properties: FIELDS, required: Object.keys(FIELDS) };

const clean = (value: unknown, max = 80) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

function cleanItems(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 300).map((item) => ({
    id: Number(item?.id),
    marathiName: clean(item?.marathiName),
    englishName: clean(item?.englishName),
    category: clean(item?.category, 30),
    typicalQuantity: clean(item?.typicalQuantity, 30),
  }));
}

export async function GET() {
  return NextResponse.json({ hasServerKey: hasServerAi() });
}

export async function POST(request: NextRequest) {
  const userKey = request.headers.get("x-gemini-key");
  try {
    await requireFamilyMember(request);
    const body = await request.json().catch(() => ({}));

    if (body.action === "describe") {
      const name = clean(body.name);
      if (!name) throw new AiError("Enter an item name first.", 400);
      const item = await generateJson({
        userKey,
        schema: NEW_ITEM,
        prompt: `${CONTEXT}\n\nFill in every field for this item. The name may be Marathi, Hindi, English or a spelling mistake of one of them. Item name: ${JSON.stringify(name)}`,
      });
      return NextResponse.json({ item });
    }

    if (body.action === "review") {
      const items = cleanItems(body.items);
      const changes = await generateJson({
        userKey,
        schema: {
          type: "ARRAY",
          items: {
            type: "OBJECT",
            properties: { id: { type: "NUMBER" }, ...FIELDS, reason: STRING },
            required: ["id", ...Object.keys(FIELDS), "reason"],
          },
        },
        prompt: `${CONTEXT}\n\nCheck this catalog. Return only items with a real mistake: a wrong or misspelled name, a name whose Marathi and English mean different things, a wrong category, or a quantity nobody would buy. Return the corrected item with its original id, and a reason of at most 12 words in simple English. Leave out items that are merely a matter of taste. Return an empty array if all are fine.\n\nCatalog:\n${JSON.stringify(items)}`,
      });
      return NextResponse.json({ items: changes });
    }

    if (body.action === "suggest") {
      const items = cleanItems(body.items);
      const suggestions = await generateJson({
        userKey,
        schema: {
          type: "ARRAY",
          items: { ...NEW_ITEM, properties: { ...FIELDS, reason: STRING }, required: [...NEW_ITEM.required, "reason"] },
        },
        prompt: `${CONTEXT}\n\nSuggest up to 25 monthly items this family probably buys that are missing from their catalog. Do not repeat an item under another name. Give a reason of at most 8 words in simple English for each.\n\nCatalog:\n${items.map((item) => `${item.marathiName} (${item.englishName})`).join(", ")}`,
      });
      return NextResponse.json({ items: suggestions });
    }

    throw new AiError("Unknown request.", 400);
  } catch (error) {
    if (error instanceof AiError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("AI request failed:", error);
    return NextResponse.json({ error: "Could not reach the AI. Try again." }, { status: 502 });
  }
}
