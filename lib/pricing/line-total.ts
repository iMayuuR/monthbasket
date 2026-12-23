export type PriceUnit = "kg" | "litre" | "piece";

const WORDS: Record<string, number> = { "पाव": 0.25, "अर्धा": 0.5, "अर्धी": 0.5, half: 0.5, quarter: 0.25 };
const FRACTIONS: Record<string, number> = { "½": 0.5, "¼": 0.25, "¾": 0.75 };

/** Turns "500 gm", "1.5 kg", "अर्धा" or "2 packets" into an amount of its base unit. */
export function parseQuantity(quantity?: string): { amount: number; unit: PriceUnit } | undefined {
  const text = (quantity ?? "")
    .toLowerCase()
    .trim()
    .replace(/[०-९]/g, (d) => String("०१२३४५६७८९".indexOf(d)));
  if (!text) return undefined;

  const word = Object.keys(WORDS).find((w) => text.startsWith(w));
  if (word) {
    return { amount: WORDS[word], unit: /l|लि|ली/.test(text.slice(word.length)) ? "litre" : "kg" };
  }

  const match = text.match(/^(\d+(?:\.\d+)?)?\s*([½¼¾])?\s*(.*)$/);
  if (!match || (!match[1] && !match[2])) return undefined;
  const amount = Number(match[1] ?? 0) + (match[2] ? FRACTIONS[match[2]] : 0);
  const unit = match[3].trim();

  if (/^(kg|kilo|किलो)/.test(unit)) return { amount, unit: "kg" };
  if (/^(gm|gram|g$|ग्रॅम|ग्राम)/.test(unit)) return { amount: amount / 1000, unit: "kg" };
  if (/^(ml|मिली)/.test(unit)) return { amount: amount / 1000, unit: "litre" };
  if (/^(l$|lit|ltr|लि|ली)/.test(unit)) return { amount, unit: "litre" };
  if (/^(dozen|डझन)/.test(unit)) return { amount: amount * 12, unit: "piece" };
  return { amount, unit: "piece" };
}

export function priceUnit(quantity?: string): PriceUnit {
  return parseQuantity(quantity)?.unit ?? "piece";
}

/** Cost of one list entry, or undefined when it has no price. An empty quantity counts as one. */
export function lineTotal(item: { price?: number; quantity?: string }): number | undefined {
  if (item.price == null) return undefined;
  const parsed = parseQuantity(item.quantity);
  return item.price * (parsed ? parsed.amount : 1);
}
