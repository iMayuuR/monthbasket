import { NextRequest, NextResponse } from "next/server";
import { requireFamilyMember } from "@/lib/server/family";
import { AiError, generateJson } from "@/lib/server/ai";

// Reading a long bill takes well over the default limit.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const FILE_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

const STRING = { type: "STRING" };
const SCHEMA = {
  type: "OBJECT",
  properties: {
    isBill: { type: "BOOLEAN" },
    store: STRING,
    date: { ...STRING, description: "YYYY-MM-DD, empty if not printed" },
    total: { type: "NUMBER", description: "Final amount paid in rupees" },
    lines: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: STRING,
          packs: { type: "NUMBER", description: "Number of packs; 1 for loose weighed goods" },
          size: { ...STRING, description: "Size of one pack or the weighed amount: '500 gm', '1 litre'. Empty if unknown" },
          amount: { type: "NUMBER", description: "Rupees paid for the whole line" },
          listNumber: { type: "INTEGER", description: "Number of the matching shopping list entry, 0 if none" },
        },
        required: ["name", "packs", "size", "amount", "listNumber"],
      },
    },
  },
  required: ["isBill", "store", "date", "total", "lines"],
};

const PROMPT = `Read this grocery bill from an Indian shop, often Reliance Fresh, Reliance Smart or JioMart.
Several files are pages or parts of the same bill: list a product that shows in two overlapping photos once.

Rules:
- One entry per purchased product, in printed order. Skip subtotals, GST rows, savings, loyalty points, round-off and payment rows.
- "amount" is what was paid for that line after its own discount, not the MRP and not the unit price.
- "total" is the final payable amount after all discounts.
- Copy numbers exactly as printed. Never invent a product or a price you cannot read.
- Dates on Indian bills are day first (DD/MM/YYYY).
- If this is not a shopping bill, set isBill to false and return no lines.

Match each product to the family's shopping list below. The list has everyday Marathi and English names, the bill has brand names: "TATA SALT 1KG" is मीठ, "WHEEL PWD" is व्हील पावडर. Match only the same kind of product.

Shopping list:
`;

const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, 80);

export async function POST(request: NextRequest) {
  try {
    await requireFamilyMember(request);
    const body = await request.json().catch(() => null);
    const files = Array.isArray(body?.files) ? body.files : [];
    const valid = files.every((file: any) => FILE_TYPES.includes(file?.mimeType) && typeof file?.base64 === "string");
    if (files.length === 0 || files.length > 10 || !valid) {
      throw new AiError("Add up to 10 photos or a PDF of the bill.", 400);
    }
    const items = Array.isArray(body.items) ? body.items.slice(0, 300) : [];
    const list = items.map(
      (item: any, i: number) => `${i + 1}. ${clean(item?.marathiName)} | ${clean(item?.name)} | ${clean(item?.quantity)}`
    );
    const bill = await generateJson({
      userKey: request.headers.get("x-gemini-key"),
      schema: SCHEMA,
      prompt: PROMPT + (list.join("\n") || "(empty)"),
      files: files.map(({ mimeType, base64 }: any) => ({ mimeType, base64 })),
    });
    return NextResponse.json(bill);
  } catch (error) {
    if (error instanceof AiError) return NextResponse.json({ error: error.message }, { status: error.status });
    console.error("Bill scan failed:", error);
    return NextResponse.json({ error: "Could not reach the AI. Try again in a minute." }, { status: 502 });
  }
}
