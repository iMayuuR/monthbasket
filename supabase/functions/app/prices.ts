import { BOOK, findInBook, UnitPrice } from "../../../lib/pricing/price-book.ts";
import { packSizeFromName, readQuantity } from "../../../lib/pricing/quantity.ts";
import { AREAS } from "./areas.ts";
import { AppError, env, rpc, supabase } from "./server.ts";

/**
 * Market prices without AI. One request from the app, and for each item:
 * 1. what families in the area paid lately, from their scanned bills, when at least three did;
 * 2. what the family's store asks online now, when there is a key for the price service.
 * Answers are shared by everyone who shops at the same store in the same area, so a price is looked up
 * once a week however many families ask for it.
 */

const FRESH_MS = 7 * 24 * 3600_000;
const AT_ONCE = 8;
const TIME_LIMIT = 60_000;
const api = () => env("QUICKCOMMERCE_URL") || "https://api.quickcommerceapi.com/v1";

interface Product {
  name: string;
  quantity?: string;
  offer_price?: number;
  mrp?: number;
  available?: boolean;
}

async function callPriceService(path: string, key: string) {
  const response = await fetch(api() + path, {
    headers: { "X-API-Key": key },
    signal: AbortSignal.timeout(20_000),
  });
  const body = await response.json().catch(() => null);
  if (response.status === 401 || response.status === 403) throw new AppError("bad_key");
  if (response.status === 402) throw new AppError("quota", 429);
  if (!response.ok) throw new AppError("prices_failed", 502);
  return body;
}

/** Asking for the remaining credits costs none. */
export const checkPriceKey = (key: string) => callPriceService("/credits", key);

/**
 * The rate most of the matching products ask. A product has to be the same thing by the app's own price book
 * ("Rice Flour" is not "Rice") and within reach of the usual rate, which keeps out gift packs and misprints.
 */
export function rateFrom(key: string, products: Product[]): { rate: number; product: string } | undefined {
  const [basis, item] = key.split(/:(.*)/s);
  const field: keyof UnitPrice = basis === "kg" ? "perBase" : "perPack";
  const found = products.flatMap(({ name, quantity, offer_price, mrp, available }) => {
    const price = Number(offer_price) || Number(mrp);
    const entry = findInBook({ name });
    const usual = entry?.[field];
    if (available === false || !(price > 0) || entry?.key !== item || !usual) return [];
    const size = [quantity, packSizeFromName(name)].map(readQuantity).find((read) => read && read.unit !== "piece");
    const rate = basis === "kg" ? (size ? price / size.amount : 0) : price / piecesIn(quantity);
    return rate > usual * 0.4 && rate < usual * 2.5 ? [{ rate, product: name.slice(0, 80) }] : [];
  });
  if (!found.length) return undefined;
  found.sort((a, b) => a.rate - b.rate);
  const middle = found[Math.floor((found.length - 1) / 2)];
  return { ...middle, rate: Math.round(middle.rate * 100) / 100 };
}

/** "pack of 4" and "4 pcs" are four pieces; "1 pack (150 g)" is one. */
const piecesIn = (quantity = "") =>
  Number(quantity.match(/pack of (\d+)|(\d+)\s*(?:pcs|pieces|units|u\b)/i)?.slice(1).find(Boolean)) || 1;

/** What to type into the store's search, where the first name in the price book is too short to find it. */
const SEARCH: Record<string, string> = {
  rice: "kolam rice", oil: "sunflower oil", salt: "iodised salt", tea: "tea powder", val: "val dal",
  "bath-soap": "bathing soap", detergent: "detergent powder", "dish-bar": "vim bar", "insect-spray": "hit spray",
  "whole-spices": "khada masala", "dry-peas": "white peas", namkeen: "farsan", antiseptic: "dettol antiseptic liquid",
};
const BY_KEY = new Map(BOOK.map((entry) => [entry.key, entry]));
const searchFor = (key: string) => {
  const item = key.split(":")[1];
  return SEARCH[item] ?? BY_KEY.get(item)?.aliases[0];
};

export async function updatePrices(user: string, body: any) {
  const keys: string[] = (Array.isArray(body.keys) ? body.keys : [])
    .filter((key: unknown): key is string => typeof key === "string" && /^(kg|pack):[a-z-]{2,40}$/.test(key))
    .slice(0, 200);
  const grant = await rpc("price_grant", { person: user });
  if (!grant) throw new AppError("no_family");
  const pin3 = String(grant.pincode ?? "").slice(0, 3);
  const place = AREAS[pin3];
  if (!place) throw new AppError("no_pincode");
  const region = `${grant.store}:${pin3}`;

  const [saved, area] = await Promise.all([
    supabase(`/rest/v1/market_prices?region=eq.${encodeURIComponent(region)}&select=key,rate,product,updated_at`),
    rpc("area_prices", { pin3 }),
  ]);
  const rates: Record<string, { rate: number; source: "store" | "families"; product?: string }> = {};
  for (const row of saved) rates[row.key] = { rate: Number(row.rate), source: "store", product: row.product };
  const paid = new Set<string>();
  for (const row of area) {
    rates[row.key] = { rate: Math.round(Number(row.rate) * 100) / 100, source: "families" };
    paid.add(row.key);
  }

  const old = Date.now() - FRESH_MS;
  const fresh = new Set(saved.filter((row: any) => Date.parse(row.updated_at) > old).map((row: any) => row.key));
  const wanted = keys.filter((key) => !fresh.has(key) && !paid.has(key) && searchFor(key));
  const serviceKey = grant.key || env("PLATFORM_PRICES_KEY");
  let problem = serviceKey ? "" : "no_key";

  const found: object[] = [];
  if (serviceKey) {
    const deadline = Date.now() + TIME_LIMIT;
    const [lat, lon] = place;
    const next = async (): Promise<void> => {
      const key = wanted.shift();
      if (!key || problem || Date.now() > deadline) return;
      const query = new URLSearchParams({
        q: searchFor(key)!, lat: String(lat), lon: String(lon), platform: grant.store, pincode: grant.pincode,
      });
      try {
        const answer = await callPriceService(`/search?${query}`, serviceKey);
        const price = rateFrom(key, answer?.data?.products ?? []);
        if (price) {
          rates[key] = { ...price, source: "store" };
          found.push({ region, key, ...price, updated_at: new Date().toISOString() });
        }
      } catch (error) {
        // A wrong or empty key ends the search. One item that fails does not.
        if (error instanceof AppError && error.code !== "prices_failed") problem = error.code;
        else console.error(`price of ${key}:`, error instanceof Error ? error.message : error);
      }
      return next();
    };
    await Promise.all(Array.from({ length: AT_ONCE }, next));
    if (found.length) {
      await supabase("/rest/v1/market_prices?on_conflict=region,key", "POST", found, { Prefer: "resolution=merge-duplicates" });
    }
  }

  return {
    rates: Object.fromEntries(keys.filter((key) => rates[key]).map((key) => [key, rates[key]])),
    looked_up: found.length,
    problem,
  };
}
