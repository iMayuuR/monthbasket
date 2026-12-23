import { GoogleGenerativeAI, Part, ResponseSchema, SchemaType } from "@google/generative-ai";
import { getGeminiApiKey } from "@/services/gemini";
import { packSizeFromName, parseQuantity } from "@/lib/pricing/quantity";
import { priceKey } from "@/lib/pricing/price-book";
import type { BillLine } from "@/lib/pricing/bills";
import type { MonthlyItem } from "@/types";

/** Tried in order, so the scan keeps working when Google retires a model. */
const MODELS = ["gemini-2.5-flash", "gemini-3.8-flash"];
const MAX_IMAGE_SIDE = 2000;
const MAX_UPLOAD_BYTES = 14 * 1024 * 1024; // Gemini rejects inline requests over 20 MB

export interface ScannedBill {
  store: string;
  date: string;
  total: number;
  lines: BillLine[];
}

export class BillScanError extends Error {}

const SCHEMA: ResponseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    isBill: { type: SchemaType.BOOLEAN },
    store: { type: SchemaType.STRING },
    date: { type: SchemaType.STRING, description: "YYYY-MM-DD, empty if not printed" },
    total: { type: SchemaType.NUMBER, description: "Final amount paid in rupees" },
    lines: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          name: { type: SchemaType.STRING },
          packs: { type: SchemaType.NUMBER, description: "Number of packs; 1 for loose weighed goods" },
          size: { type: SchemaType.STRING, description: "Size of one pack or the weighed amount: '500 gm', '1 litre'. Empty if unknown" },
          amount: { type: SchemaType.NUMBER, description: "Rupees paid for the whole line" },
          listNumber: { type: SchemaType.INTEGER, description: "Number of the matching shopping list entry, 0 if none" },
        },
        required: ["name", "packs", "size", "amount", "listNumber"],
      },
    },
  },
  required: ["isBill", "store", "date", "total", "lines"],
};

const buildPrompt = (items: MonthlyItem[]) => `Read this grocery bill from an Indian shop (often Reliance Fresh, Reliance Smart or JioMart).
Several images are pages or parts of the same bill: list an item that appears in two overlapping photos once.

Rules:
- One entry per purchased product, in printed order. Skip subtotals, GST/CGST/SGST rows, savings, loyalty points, round-off and payment rows.
- "amount" is what was actually paid for that line after its own discount, not the MRP and not the unit price.
- "total" is the final payable amount after all discounts.
- Copy numbers exactly as printed. Never invent an item or a price you cannot read.
- Dates on Indian bills are day first (DD/MM/YYYY).
- If this is not a shopping bill, set isBill to false and return no lines.

Match each product to the family's shopping list below. The list is in Marathi with rough English names, the bill uses brand names: "SURF/WHEEL PWD" is व्हील पावडर, "TATA SALT" is मीठ. Match only when it is the same kind of product.

Shopping list:
${items.map((item, i) => `${i + 1}. ${item.marathiName} | ${item.name} | ${item.quantity || "-"}`).join("\n") || "(empty)"}`;

const readBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/** Phone photos are 5-10 MB; this keeps the print readable at a tenth of that. */
export async function prepareBillFile(file: File): Promise<Blob> {
  if (file.type === "application/pdf") return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new BillScanError(`Could not open ${file.name}. Use a JPG, PNG or PDF.`);
  }
  // Long receipts are tall and thin, so limit the area rather than only the height.
  const scale = Math.min(1, MAX_IMAGE_SIDE / Math.min(bitmap.width, bitmap.height), 5000 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  if (!blob) throw new BillScanError("Could not prepare the photo. Try a smaller one.");
  return blob;
}

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const createLine = (line: Partial<BillLine> = {}): BillLine => ({
  id: newId(),
  name: "",
  quantity: "1",
  amount: 0,
  itemKey: "",
  ...line,
});

const localDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;

const validDate = (text: unknown) =>
  typeof text === "string" && /^\d{4}-\d{2}-\d{2}$/.test(text) && !Number.isNaN(Date.parse(text)) && text <= localDate()
    ? text
    : localDate();

const positive = (value: unknown) => (typeof value === "number" && Number.isFinite(value) && value > 0 ? value : 0);

/** Turns the model's answer into bill lines, trusting nothing about its shape. */
export function readScanResult(data: any, items: MonthlyItem[]): ScannedBill {
  const rawLines: any[] = Array.isArray(data?.lines) ? data.lines : [];
  if (data?.isBill === false || rawLines.length === 0) {
    throw new BillScanError("No bill items found. Take a straight, well-lit photo of the whole bill.");
  }

  const lines = rawLines
    .filter((raw) => typeof raw?.name === "string" && raw.name.trim() && positive(raw.amount))
    .map((raw) => {
      const name = raw.name.trim();
      const packs = positive(raw.packs) || 1;
      const printedSize = typeof raw.size === "string" ? raw.size.trim() : "";
      const size = parseQuantity(printedSize).kind !== "count" ? printedSize : packSizeFromName(name);
      const key = priceKey({ name });
      const item =
        items[Number(raw.listNumber) - 1] ?? items.find((candidate) => priceKey(candidate) === key);
      return createLine({
        name,
        quantity: size ? (packs === 1 ? size : `${packs} x ${size}`) : String(packs),
        amount: positive(raw.amount),
        itemId: item?.id,
      });
    });

  if (lines.length === 0) {
    throw new BillScanError("Could not read any prices. Try a clearer photo.");
  }
  return {
    store: typeof data.store === "string" ? data.store.trim() : "",
    date: validDate(data.date),
    total: positive(data.total) || lines.reduce((sum, line) => sum + line.amount, 0),
    lines,
  };
}

function explain(error: unknown): BillScanError {
  if (error instanceof BillScanError) return error;
  const status = (error as { status?: number })?.status;
  const text = error instanceof Error ? error.message : "";
  if (status === 429) return new BillScanError("Gemini's limit is used up for now. Try again in a few minutes.");
  if (status === 403 || /API[_ ]key/i.test(text)) {
    return new BillScanError("Gemini did not accept the API key. Check it in settings.");
  }
  if (status && status >= 500) return new BillScanError("Gemini is busy. Try again in a minute.");
  if (error instanceof SyntaxError) return new BillScanError("The bill could not be read fully. Try again, or scan it in two photos.");
  return new BillScanError("Could not reach Gemini. Check your internet and try again.");
}

export async function scanBill(files: Blob[], items: MonthlyItem[]): Promise<ScannedBill> {
  const apiKey = getGeminiApiKey();
  if (!apiKey) throw new BillScanError("Add a Gemini API key in settings to scan bills.");
  if (files.reduce((sum, file) => sum + file.size, 0) > MAX_UPLOAD_BYTES) {
    throw new BillScanError("These files are too big together. Scan fewer pages at a time.");
  }

  try {
    const parts: Part[] = await Promise.all(
      files.map(async (file) => ({ inlineData: { mimeType: file.type, data: await readBase64(file) } }))
    );
    const client = new GoogleGenerativeAI(apiKey);
    for (let i = 0; ; i++) {
      try {
        const model = client.getGenerativeModel(
          {
            model: MODELS[i],
            generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
          },
          { timeout: 90_000 }
        );
        const result = await model.generateContent([buildPrompt(items), ...parts]);
        return readScanResult(JSON.parse(result.response.text()), items);
      } catch (error) {
        const retired = (error as { status?: number })?.status === 404;
        if (!retired || i === MODELS.length - 1) throw error;
      }
    }
  } catch (error) {
    console.error("Bill scan failed:", error);
    throw explain(error);
  }
}
