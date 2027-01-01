import { NextRequest, NextResponse } from "next/server";
import { requireFamilyMember } from "@/lib/server/family";
import { AiError, generateJson } from "@/lib/server/ai";
import { PRICE_BATCH } from "@/lib/pricing/market";

// Searching the web takes well over the default limit.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const SCHEMA = {
  type: "ARRAY",
  items: {
    type: "OBJECT",
    properties: {
      number: { type: "INTEGER", description: "Number of the item in the list" },
      price: { type: "NUMBER", description: "Selling price of one pack in rupees" },
      size: { type: "STRING", description: "Size of that pack: '1 kg', '500 gm', '1 litre', '1 piece'" },
      site: { type: "STRING", description: "Website the price is from, such as bigbasket.com" },
    },
    required: ["number", "price", "size", "site"],
  },
};

const prompt = (today: string, items: string[]) => `Today is ${today}. Search the web for what these groceries cost in India now, for a family near Mumbai that shops at Reliance Smart and JioMart.

Rules:
- Use current prices from Indian shops (JioMart, BigBasket, DMart, Blinkit, Amazon.in), government retail price data, or today's Mumbai vegetable and fruit rates. Ignore old pages.
- Give the selling price after discount, not the MRP and not a wholesale (mandi) price. Do not use IndiaMART, TradeIndia, Hyperpure or other sites that sell in bulk.
- Choose an ordinary, mid-priced product of the kind and quality the current price suggests, not the cheapest or a premium one.
- For an item priced per kg or litre, "size" is the weight or volume of the pack. For an item priced per piece, give the price of one ordinary piece or pack and write "1 piece".
- Search for every item in the list, one by one.
- Leave an item out when the search shows no price for it. Never answer from memory and never repeat the current price as a guess.

Items:
${items.join("\n")}`;

/** Bulk sellers turn up in searches even when told not to, and their prices are too low. */
const WHOLESALE = /indiamart|tradeindia|hyperpure|udaan|napanta|agmarknet|commodity/i;

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

export async function POST(request: NextRequest) {
  try {
    await requireFamilyMember(request);
    const body = await request.json().catch(() => null);
    const items = Array.isArray(body?.items) ? body.items : [];
    if (items.length === 0 || items.length > PRICE_BATCH) throw new AiError("Unknown request.", 400);
    const today = new Date().toLocaleDateString("en-IN", { dateStyle: "long", timeZone: "Asia/Kolkata" });
    const found = await generateJson({
      userKey: request.headers.get("x-gemini-key"),
      search: true,
      schema: SCHEMA,
      prompt: prompt(
        today,
        items.map((item: any, i: number) => {
          const unit = item?.basis === "pack" ? "piece" : "kg or litre";
          const now = Number(item?.price) > 0 ? `now ₹${Number(item.price)} per ${unit}` : `priced per ${unit}`;
          return `${i + 1}. ${clean(item?.englishName)} | ${clean(item?.marathiName)} | ${now}`;
        })
      ),
    });
    const retail = Array.isArray(found) ? found.filter((answer) => !WHOLESALE.test(String(answer?.site))) : [];
    return NextResponse.json({ found: retail });
  } catch (error) {
    if (error instanceof AiError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Price check failed:", error);
    return NextResponse.json({ error: "Could not look up prices. Try again in a minute." }, { status: 502 });
  }
}
