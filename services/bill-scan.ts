import { packSizeFromName, readQuantity } from "@/lib/pricing/quantity";
import { priceKey } from "@/lib/pricing/price-book";
import type { BillLine } from "@/lib/pricing/bills";
import type { MonthlyItem } from "@/types";
import { getUserKey } from "./ai";
import { authHeaders } from "@/lib/supabase";

/** Vercel refuses requests over 4.5 MB, and base64 adds a third. */
const MAX_TOTAL_BYTES = 3.2 * 1024 * 1024;
/** Shorter side in pixels and JPEG quality, from best to smallest. */
const SIZES = [
  { side: 1600, quality: 0.8 },
  { side: 1200, quality: 0.7 },
  { side: 900, quality: 0.6 },
];

export interface ScannedBill {
  store: string;
  date: string;
  total: number;
  lines: BillLine[];
}

export class BillScanError extends Error {
  constructor(message: string, readonly needsKey = false) {
    super(message);
  }
}

const isPdf = (file: Blob) => file.type === "application/pdf";

async function shrink(file: File, { side, quality }: (typeof SIZES)[number]): Promise<Blob> {
  if (isPdf(file)) return file;
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new BillScanError(`Could not open ${file.name}. Use a JPG, PNG or PDF.`);
  }
  // Receipts are tall and thin, so the short side decides whether the print stays readable.
  const { width, height } = bitmap;
  const scale = Math.min(1, side / Math.min(width, height), (side * 3) / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", quality));
  if (!blob) throw new BillScanError("Could not prepare the photo. Try a smaller one.");
  return blob;
}

/** Phone photos are 5 to 10 MB each. Uses the best quality that fits in one request. */
export async function prepareBillFiles(files: File[]): Promise<Blob[]> {
  for (const size of SIZES) {
    const prepared = await Promise.all(files.map((file) => shrink(file, size)));
    if (prepared.reduce((sum, file) => sum + file.size, 0) <= MAX_TOTAL_BYTES) return prepared;
  }
  throw new BillScanError("These files are too big together. Scan fewer pages at a time.");
}

const readBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export const createLine = (line: Partial<BillLine> = {}): BillLine => ({
  id: newId(),
  name: "",
  quantity: "1",
  amount: 0,
  itemKey: "",
  ...line,
});

export const localDate = (date = new Date()) =>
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
      const size = (readQuantity(printedSize)?.unit ?? "piece") !== "piece" ? printedSize : packSizeFromName(name);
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

export async function scanBill(files: Blob[], items: MonthlyItem[]): Promise<ScannedBill> {
  let response: Response;
  try {
    response = await fetch("/api/bill-scan", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-gemini-key": getUserKey(), ...(await authHeaders()) },
      body: JSON.stringify({
        files: await Promise.all(files.map(async (file) => ({ mimeType: file.type, base64: await readBase64(file) }))),
        items: items.map(({ marathiName, name, quantity }) => ({ marathiName, name, quantity })),
      }),
    });
  } catch {
    throw new BillScanError("No internet connection. Try again, or type the bill in.");
  }
  const data = await response.json().catch(() => null);
  if (!response.ok) {
    throw new BillScanError(data?.error ?? "The bill could not be read. Try again.", response.status === 401);
  }
  return readScanResult(data, items);
}
