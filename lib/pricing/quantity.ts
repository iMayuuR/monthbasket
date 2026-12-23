/**
 * Reads the quantities people actually write on a grocery list:
 * "500 gm", "2 x 500 g", "अर्धा", "पाव", "१ लिटर", "4", "1 packet".
 */

export type QuantityKind = "mass" | "volume" | "count";

export interface ParsedQuantity {
  kind: QuantityKind;
  /** Total in kg, litres or pieces. */
  amount: number;
  /** How many packs that total is made of ("2 x 500 gm" is 2). */
  packs: number;
}

const UNITS: Record<string, { kind: QuantityKind; factor: number }> = {};

const addUnits = (kind: QuantityKind, factor: number, names: string) => {
  names.split(" ").forEach((name) => {
    UNITS[name] = { kind, factor };
  });
};

addUnits("mass", 1, "kg kgs kilo kilos kilogram kilograms किलो किग्रा केजी");
addUnits("mass", 0.001, "g gm gms gr grm gram grams ग्रॅम ग्राम ग्रा");
addUnits("mass", 0.933, "सेर");
addUnits("mass", 3.2, "gon");
addUnits("mass", 14.5, "shep");
addUnits("volume", 1, "l lt ltr ltrs litre litres liter liters लिटर लीटर ली");
addUnits("volume", 0.001, "ml मिली एमएल");
addUnits("count", 12, "dozen doz डझन डर्जन दर्जन");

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

export function parseQuantity(text?: string): ParsedQuantity {
  const tokens =
    toAsciiDigits(text ?? "")
      .toLowerCase()
      .replace(/(\d),(?=\d{3})/g, "$1")
      .replace(/(\d+(?:\.\d+)?)\s*\+\s*(\d+(?:\.\d+)?)/g, (_, a, b) => String(Number(a) + Number(b)))
      .match(/\d+\/\d+|\d*\.?\d+|[\p{L}\p{M}]+/gu) ?? [];

  let measured: { kind: QuantityKind; amount: number } | null = null;
  let pending: number | null = null;
  let pendingIsFraction = false;
  let packs = 1;

  const measure = (kind: QuantityKind, amount: number) => {
    measured =
      measured && measured.kind === kind
        ? { kind, amount: measured.amount + amount }
        : measured ?? { kind, amount };
    pending = null;
    pendingIsFraction = false;
  };

  // A number nobody claimed with a unit is a pack count, unless it was "half".
  const flush = () => {
    if (pending === null) return;
    if (pendingIsFraction) measure("mass", pending);
    else packs *= pending;
    pending = null;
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
      const unit = UNITS[token];
      measure(unit.kind, (pending ?? 1) * unit.factor);
    }
  }
  flush();

  const total = measured as { kind: QuantityKind; amount: number } | null;
  return total
    ? { kind: total.kind, amount: total.amount * packs, packs }
    : { kind: "count", amount: packs, packs };
}

/** Pulls a pack size out of a printed product name: "TOOR DAL 1KG" gives "1kg". */
export function packSizeFromName(name: string): string | undefined {
  const match = toAsciiDigits(name).match(/(\d+(?:\.\d+)?)\s*(kgs?|gms?|g|ltrs?|litres?|l|ml)(?![a-z])/i);
  return match ? `${match[1]} ${match[2].toLowerCase()}` : undefined;
}
