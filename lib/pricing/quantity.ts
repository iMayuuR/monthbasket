/**
 * Reads the quantities people actually write on a grocery list:
 * "500 gm", "2 x 500 g", "अर्धा", "पाव", "१ लिटर", "4", "1 packet".
 */

export type PriceUnit = "kg" | "litre" | "piece" | "गोण";

export interface Quantity {
  unit: PriceUnit;
  /** Total in that unit. */
  amount: number;
  /** How many packs that total is made of ("2 x 500 gm" is 2). */
  packs: number;
}

const UNITS: Record<string, { unit: PriceUnit; factor: number }> = {};

const addUnits = (unit: PriceUnit, factor: number, names: string) => {
  names.split(" ").forEach((name) => {
    UNITS[name] = { unit, factor };
  });
};

addUnits("kg", 1, "kg kgs kilo kilos kilogram kilograms किलो किग्रा केजी");
addUnits("kg", 0.001, "g gm gms gr grm gram grams ग्रॅम ग्राम ग्रा");
addUnits("kg", 0.933, "सेर");
addUnits("गोण", 1, "गोण गोणी गोणि gon goni sack sacks");
addUnits("kg", 14.5, "shep");
addUnits("litre", 1, "l lt ltr ltrs litre litres liter liters लिटर लीटर ली");
addUnits("litre", 0.001, "ml मिली एमएल");
addUnits("piece", 12, "dozen doz डझन डर्जन दर्जन");

/** Fractions that mean kilos when written alone, as in "मैदा अर्धा". */
const FRACTIONS: Record<string, number> = {
  पाव: 0.25,
  पावशेर: 0.25,
  अर्धा: 0.5,
  अर्धी: 0.5,
  अर्धे: 0.5,
  अर्ध: 0.5,
  आधा: 0.5,
  half: 0.5,
  quarter: 0.25,
  पाऊण: 0.75,
  सव्वा: 1.25,
  दीड: 1.5,
  डेढ: 1.5,
  अडीच: 2.5,
  ढाई: 2.5,
};

export const toAsciiDigits = (text: string) =>
  text.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x0966));

const readNumber = (token: string) => {
  const [top, bottom] = token.split("/").map(Number);
  return bottom ? top / bottom : top;
};

const SYMBOLS: Record<string, string> = { "½": "1/2", "¼": "1/4", "¾": "3/4" };

/** Undefined when the text holds no quantity at all. */
export function readQuantity(text?: string): Quantity | undefined {
  const tokens =
    toAsciiDigits(text ?? "")
      .toLowerCase()
      .replace(/(\d),(?=\d{3})/g, "$1")
      .replace(/(\d*)\s*([½¼¾])/g, (_, whole, symbol) =>
        whole ? String(Number(whole) + readNumber(SYMBOLS[symbol])) : SYMBOLS[symbol]
      )
      .replace(/(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)/g, (_, a, b) => String(Number(a) + Number(b)))
      .match(/\d+\/\d+|\d*\.?\d+|[\p{L}\p{M}]+/gu) ?? [];

  let measured: { unit: PriceUnit; amount: number } | undefined;
  let pending: number | undefined;
  let pendingIsFraction = false;
  let packs = 1;
  let found = false;

  const measure = (unit: PriceUnit, amount: number) => {
    const before = measured?.unit === unit ? measured.amount : 0;
    measured = { unit, amount: before + amount };
    pending = undefined;
    pendingIsFraction = false;
  };

  // A number nobody claimed with a unit is a pack count, unless it was "half".
  const flush = () => {
    if (pending === undefined) return;
    if (pendingIsFraction) measure("kg", pending);
    else packs *= pending;
    pending = undefined;
  };

  for (const token of tokens) {
    if (/^[\d.]/.test(token)) {
      flush();
      pending = readNumber(token);
    } else if (token in FRACTIONS) {
      // "2 पाव" is two quarters.
      pending = (pending ?? 1) * FRACTIONS[token];
      pendingIsFraction = true;
    } else if (token in UNITS) {
      const { unit, factor } = UNITS[token];
      measure(unit, (pending ?? 1) * factor);
    } else {
      continue;
    }
    found = true;
  }
  flush();

  if (!found) return undefined;
  return measured
    ? { unit: measured.unit, amount: measured.amount * packs, packs }
    : { unit: "piece", amount: packs, packs };
}

const SMALLER: Partial<Record<PriceUnit, string>> = { kg: "gm", litre: "ml" };

/**
 * Corrects a slip like "250 लिटर" to "250 ml". Nobody buys 100 litres or kilos
 * of anything here, and it would put a lakh of rupees on the list.
 */
export function tidyQuantity(text: string): string {
  return text.replace(/([\d०-९][\d०-९.]*)\s*([\p{L}\p{M}]+)/gu, (whole, digits, word) => {
    const unit = UNITS[word.toLowerCase()];
    const small = unit?.factor === 1 && SMALLER[unit.unit];
    return small && Number(toAsciiDigits(digits)) >= 100 ? `${toAsciiDigits(digits)} ${small}` : whole;
  });
}

/** Pulls a pack size out of a printed product name: "TOOR DAL 1KG" gives "1kg". */
export function packSizeFromName(name: string): string | undefined {
  const match = toAsciiDigits(name).match(/(\d+(?:\.\d+)?)\s*(kgs?|gms?|g|ltrs?|litres?|l|ml)(?![a-z])/i);
  return match ? `${match[1]} ${match[2].toLowerCase()}` : undefined;
}
