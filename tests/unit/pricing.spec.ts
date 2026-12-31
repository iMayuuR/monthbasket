import { test, expect } from '@playwright/test';
import { readQuantity, packSizeFromName, tidyQuantity } from '@/lib/pricing/quantity';
import { findInBook, priceKey } from '@/lib/pricing/price-book';
import { Bill, estimateItem, learnPrices, monthCosts } from '@/lib/pricing/bills';
import { itemsToCheck, readFoundPrices } from '@/services/price-check';
import { lineTotal } from '@/lib/pricing/line-total';
import { readScanResult } from '@/services/bill-scan';
import { BASE_GROCERY_ITEMS } from '@/lib/base-items';

const NO_PRICES = { learned: {}, typed: {} };

const item = (id: number, marathiName: string, name: string, quantity: string, extra = {}) => ({
  id, catalogItemId: id, marathiName, name, quantity, category: 'Other', checked: false, addedAt: '2026-06-01', ...extra,
});

const bill = (id: string, date: string, lines: any[], extra = {}): Bill => ({
  id, date, monthKey: date.slice(0, 7), store: 'Reliance Fresh', createdAt: date,
  total: lines.reduce((sum, line) => sum + line.amount, 0),
  lines: lines.map((line, i) => ({ id: `${id}-${i}`, name: line.itemKey, ...line })),
  ...extra,
});

test.describe('quantities', () => {
  const cases: [string, string, number, number][] = [
    ['500 gm', 'kg', 0.5, 1],
    ['2 x 500 g', 'kg', 1, 2],
    ['अर्धा', 'kg', 0.5, 1],
    ['अर्धा - 2', 'kg', 1, 2],
    ['अर्धा किलो', 'kg', 0.5, 1],
    ['पाव', 'kg', 0.25, 1],
    ['पाव किलो', 'kg', 0.25, 1],
    ['2 पाव', 'kg', 0.5, 1],
    ['1/2 kg', 'kg', 0.5, 1],
    ['२ किलो', 'kg', 2, 1],
    ['1.5kg', 'kg', 1.5, 1],
    ['5 + 2 kg', 'kg', 7, 1],
    ['1 लिटर', 'litre', 1, 1],
    ['500ml', 'litre', 0.5, 1],
    ['1 dozen', 'piece', 12, 1],
    ['3 packet', 'piece', 3, 3],
    ['4', 'piece', 4, 4],
    ['1½ kg', 'kg', 1.5, 1],
    ['¼ kg', 'kg', 0.25, 1],
    ['1 box', 'piece', 1, 1],
  ];
  for (const [text, kind, amount, packs] of cases) {
    test(`reads ${JSON.stringify(text)}`, () => {
      const parsed = readQuantity(text)!;
      expect(parsed.unit).toBe(kind);
      expect(parsed.amount).toBeCloseTo(amount);
      expect(parsed.packs).toBe(packs);
    });
  }

  test('reads pack sizes printed in product names', () => {
    expect(packSizeFromName('TOOR DAL 1KG')).toBe('1 kg');
    expect(packSizeFromName('MEDIMIX 125G SOAP')).toBe('125 g');
    expect(packSizeFromName('VIM BAR')).toBeUndefined();
  });

  test('a slip between ml and litre is corrected, real amounts are not', () => {
    expect(['250 लिटर', '५०० kg', '2 x 200 litre', '250लिटर'].map(tidyQuantity)).toEqual(['250 ml', '500 gm', '2 x 200 ml', '250 ml']);
    for (const text of ['5 लिटर', '50 kg', '500 gm', '250 ml', '1.250 kg', '100 pieces', 'अर्धा', '1 गोण']) {
      expect(tidyQuantity(text)).toBe(text);
    }
  });

  test('line totals scale by weight, not by the bare number', () => {
    expect(lineTotal({ price: 60, quantity: '500 gm' })).toBe(30);
    expect(lineTotal({ price: 60, quantity: '2 kg' })).toBe(120);
    expect(lineTotal({ quantity: '2 kg' })).toBeUndefined();
  });
});

// Mummy's handwritten June 2026 list.
const JUNE: [string, string][] = [
  ['साखर', '2 kg'], ['तूरडाळ', '4 kg'], ['मूगडाळ', 'अर्धा'], ['साल वाली मूगडाळ', 'अर्धा'], ['ज्वारी', 'पाव'],
  ['बाजरी', 'पाव'], ['मखाणे', '2'], ['गहू', '5 + 2 kg'], ['तांदूळ', '1 kg'], ['पोहे', 'अर्धा - 2'], ['मैदा', 'अर्धा'],
  ['छोले', 'अर्धा'], ['चणे', 'अर्धा'], ['वाल', 'अर्धा'], ['मटकी', 'अर्धा'], ['मूग', 'अर्धा'], ['चहापावडर', '1'],
  ['रवा', 'अर्धा'], ['शेंगदाणे', 'अर्धा'], ['मीठ', '1'], ['हिंग', '1'], ['बेसन', 'अर्धा'], ['बिस्किट', '1'],
  ['वेलची', ''], ['जिरे', ''], ['राई', ''], ['खडामसाला', ''], ['कैरी लोणचे', ''], ['कोलगेट', ''], ['कम्फर्ट', '4'],
  ['व्हीलपावडर', '4'], ['विमबार', '4'], ['मेडीमिक्स', ''], ['हार्पिक', '2'], ['झाडू', '2'], ['लोणचे मसाला', '100 gm'],
  ['मुसली', ''], ['खोबरेल', ''], ['हॅन्डवॉश', ''], ['कपडे साबण', ''], ['तूप', 'अर्धा'], ['डालडा', 'अर्धा'],
  ['चणाडाळ', 'अर्धा'], ['हिट', ''], ['इंडिका ईझी ब्लॅक', '2'], ['तेल', '5 लिटर'],
];

test.describe('estimates', () => {
  test("the June list gets a price for every item", () => {
    const estimates = JUNE.map(([marathiName, quantity]) => ({
      marathiName, ...estimateItem({ marathiName, name: '', quantity }, NO_PRICES),
    }));
    expect(estimates.filter((e) => e.source !== 'market')).toEqual([]);
    expect(estimates.filter((e) => e.total < 5 || e.total > 1000)).toEqual([]);
    const total = estimates.reduce((sum, e) => sum + e.total, 0);
    expect(total).toBeGreaterThan(4000);
    expect(total).toBeLessThan(10000);
  });

  test('every built-in catalog item is in the price book', () => {
    expect(BASE_GROCERY_ITEMS.filter((entry) => !findInBook(entry)).map((entry) => entry.marathiName)).toEqual([]);
  });

  test('no built-in item costs a silly amount for its usual quantity', () => {
    const odd = BASE_GROCERY_ITEMS.map((entry) => {
      const { total, source } = estimateItem({ ...entry, name: entry.englishName, quantity: entry.typicalQuantity }, NO_PRICES);
      return { name: entry.englishName, total, source };
    }).filter(({ total, source }) => source !== 'market' || total < 5 || total > 2000);
    expect(odd).toEqual([]);
  });

  test('a rate of a few paise per litre is ignored', () => {
    const dettol = { name: 'Dettol', marathiName: 'डेटॉल', quantity: '250 ml', category: 'Personal Care', price: 0.3 };
    expect(estimateItem(dettol, NO_PRICES)).toMatchObject({ source: 'market', total: 140 });
  });

  test('similar names stay separate', () => {
    const key = (name: string) => priceKey({ name });
    expect(key('Coconut Oil')).toBe('coconut-oil');
    expect(key('Milk Powder')).toBe('milk-powder');
    expect(key('Milk Biscuits')).toBe('biscuits');
    expect(key('FORTUNE BESAN 500G')).toBe('besan');
    expect(key('Moong Dal')).not.toBe(key('Moong'));
    expect(key('Chana Dal')).not.toBe(key('Chana'));
    expect(key('Dragon Scale')).toBe('name:dragon scale');
  });

  test('a price typed on the item beats everything', () => {
    const learned = learnPrices([bill('a', '2026-06-01', [{ itemKey: 'sugar', quantity: '1 kg', amount: 50 }])]);
    const estimate = estimateItem({ name: 'Sugar', quantity: '2 kg', price: 45 }, { learned, typed: {} });
    expect(estimate).toMatchObject({ total: 90, source: 'manual', unit: 'kg' });
  });

  test('a price typed for the catalog item is used until a bill replaces it', () => {
    const typed = { 5: 40 };
    expect(estimateItem({ name: 'Sugar', quantity: '2 kg', catalogItemId: 5 }, { learned: {}, typed })).toMatchObject({
      total: 80, source: 'manual',
    });
  });

  test('unknown items fall back to a category guess', () => {
    expect(estimateItem({ name: 'Dragon Scale', category: 'Spices', quantity: '200 gm' }, NO_PRICES)).toMatchObject({
      source: 'guess', total: 100,
    });
  });
});

test.describe('learning from bills', () => {
  const learn = (...lines: [string, string, number][]) =>
    learnPrices(lines.map(([date, quantity, amount], i) => bill(String(i), date, [{ itemKey: 'sugar', quantity, amount }])));

  test('a bill changes the next estimate, whatever pack size was bought', () => {
    const learned = learn(['2026-06-01', '2 x 500 gm', 50]);
    const estimate = estimateItem({ marathiName: 'साखर', quantity: '3 kg' }, { learned, typed: {} });
    expect(estimate).toMatchObject({ source: 'bill', rate: 50, total: 150 });
  });

  test('the newest bill counts most, in any order of entry', () => {
    const learned = learn(['2026-04-01', '1 kg', 40], ['2026-06-01', '1 kg', 60], ['2026-05-01', '1 kg', 50]);
    expect(learned.sugar.perBase).toBeCloseTo(60 * 0.6 + 50 * 0.3 + 40 * 0.1);
    expect(learned.sugar).toMatchObject({ lastBought: '2026-06-01', timesBought: 3 });
  });

  test('a list that says "2" uses the price of a pack', () => {
    const learned = learnPrices([bill('a', '2026-06-01', [{ itemKey: 'bath-soap', quantity: '4 x 125 g', amount: 180 }])]);
    expect(estimateItem({ marathiName: 'मेडिमिक्स', quantity: '2' }, { learned, typed: {} }).total).toBeCloseTo(90);
  });

  test('a bill without a size still prices a list written in kilos', () => {
    const learned = learnPrices([bill('a', '2026-06-01', [{ itemKey: 'toor-dal', quantity: '1', amount: 160 }])]);
    expect(estimateItem({ marathiName: 'तूरडाळ', quantity: '4 kg' }, { learned, typed: {} }).total).toBe(640);
  });
});

test.describe('month summary', () => {
  const items = [
    item(1, 'साखर', 'Sugar', '2 kg'),
    item(2, 'मैदा', 'Flour', '500 gm'),
    item(3, 'मीठ', 'Salt', '1', { checked: true }),
  ];
  const june = bill('a', '2026-06-05', [
    { itemKey: 'sugar', quantity: '2 kg', amount: 100, itemId: 1, estimated: 122 },
    { itemKey: 'chips', quantity: '1', amount: 20 },
  ], { total: 115 });

  test('splits estimate, paid, remaining and extras', () => {
    const summary = monthCosts('2026-06', items, [june], { learned: learnPrices([june]), typed: {} });
    // Sugar keeps its pre-shopping estimate even though the bill taught a new price.
    expect(summary.estimated).toBeCloseTo(122 + 30 + 28);
    expect(summary.paid).toBe(115);
    expect(summary.boughtWithoutBill).toBeCloseTo(28);
    expect(summary.toBuy).toBeCloseTo(30);
    expect(summary.matched).toEqual({ estimated: 122, paid: 100, count: 1 });
    expect(summary.extras).toEqual({ paid: 20, count: 1 });
  });

  test('no bill means unknown, not zero', () => {
    expect(monthCosts('2026-07', items, [june], NO_PRICES).paid).toBeNull();
  });
});

test.describe('scan results', () => {
  const items = [item(11, 'साखर', 'Sugar', '2 kg'), item(12, 'विमबार', 'Vim Bar', '4')];
  const scan = (lines: any[], extra = {}) =>
    readScanResult({ isBill: true, store: 'JioMart', date: '2026-06-04', total: 200, lines, ...extra }, items);

  test('matches by list number, then by name', () => {
    const { lines } = scan([
      { name: 'MADHUR SUGAR 1KG', packs: 2, size: '', amount: 110, listNumber: 1 },
      { name: 'VIM BAR', packs: 4, size: '', amount: 80, listNumber: 0 },
      { name: 'LAYS CHIPS', packs: 1, size: '', amount: 20, listNumber: 99 },
    ]);
    expect(lines.map((l) => [l.quantity, l.itemId])).toEqual([['2 x 1 kg', 11], ['4', 12], ['1', undefined]]);
  });

  test('survives junk in the answer', () => {
    const { lines, date, total } = scan(
      [{ name: 'SUGAR', packs: -1, size: null, amount: 55 }, { name: '', amount: 5 }, { name: 'X', amount: 'abc' }, null],
      { date: '31/02/2026', total: null }
    );
    expect(lines).toHaveLength(1);
    expect(lines[0].quantity).toBe('1');
    expect(total).toBe(55);
    expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  test('explains when the photo is not a bill', () => {
    expect(() => scan([], { isBill: false })).toThrow(/No bill items found/);
    expect(() => readScanResult(null, items)).toThrow(/No bill items found/);
  });
});

test.describe('rice by the गोण', () => {
  const rice = { name: 'Rice', marathiName: 'तांदूळ', catalogItemId: 1, quantity: '2 गोण' };

  test('has its own unit, however it is written', () => {
    for (const text of ['1 गोण', 'गोण', '१ गोणी', '1 Gon']) {
      expect(readQuantity(text), text).toMatchObject({ unit: 'गोण', amount: 1 });
    }
  });

  test('costs what the family pays until a bill says otherwise', () => {
    expect(estimateItem(rice, NO_PRICES)).toMatchObject({ total: 3800, source: 'market', unit: 'गोण' });
    const itemKey = priceKey(rice);
    const learned = learnPrices([
      { id: 'b', monthKey: '2026-12', store: '', date: '2026-12-01', total: 1600, createdAt: '',
        lines: [{ id: 'l', name: 'Rice', quantity: '1 गोण', amount: 1600, itemKey }] },
    ]);
    expect(estimateItem(rice, { learned, typed: {} })).toMatchObject({ total: 3200, source: 'bill', unit: 'गोण' });
    expect(estimateItem({ ...rice, quantity: '1 kg' }, { learned, typed: {} }).total).toBeLessThan(200);
  });

  test('a bill in kg does not replace the sack price', () => {
    const itemKey = priceKey(rice);
    const learned = learnPrices([
      { id: 'b', monthKey: '2026-12', store: '', date: '2026-12-01', total: 300, createdAt: '',
        lines: [{ id: 'l', name: 'Rice', quantity: '5 kg', amount: 300, itemKey }] },
    ]);
    expect(estimateItem(rice, { learned, typed: {} }).total).toBe(3800);
  });
});

test.describe('market prices found online', () => {
  const rice = { id: 1, marathiName: 'तांदूळ', englishName: 'Rice', category: 'Grains', typicalQuantity: '1 गोण' };
  const toor = { id: 2, marathiName: 'तूरडाळ', englishName: 'Toor Dal', category: 'Pulses', typicalQuantity: '1 kg' };
  const lemon = { id: 3, marathiName: 'लिंबू', englishName: 'Lemon', category: 'Vegetables', typicalQuantity: '6 pieces' };
  const own = { id: 4, marathiName: 'गूढ', englishName: 'Mystery', category: 'Snacks', typicalQuantity: '200 gm' };
  const catalog = [rice, toor, lemon, own];

  test('typed and billed items are left alone, others are checked once', () => {
    const context = { learned: learnPrices([bill('a', '2026-06-01', [{ itemKey: 'lemon', quantity: '6', amount: 30 }])]), typed: { 2: 170 } };
    expect(itemsToCheck([...catalog, { ...rice, id: 9 }], context).map(({ item, basis }) => [item.id, basis])).toEqual([[1, 'kg'], [4, 'kg']]);
  });

  test('answers become rates, and bad ones are dropped', () => {
    const { changes, found } = readFoundPrices([
      { number: 1, price: 385, size: '5 kg', site: 'jiomart.com' },
      { number: 2, price: 87, size: '500 gm', site: 'x' },
      { number: 2, price: 0, size: '1 kg', site: 'x' },
      { number: 3, price: 30, size: '1 piece', site: 'x' },
      { number: 4, price: 50, size: '1 piece', site: 'x' },
      { number: 99, price: 50, size: '1 kg', site: 'x' },
    ], itemsToCheck(catalog, NO_PRICES), NO_PRICES);
    expect(changes).toMatchObject([
      { key: 'market:kg:rice', value: 77, before: 1900, after: 2090, unit: 'गोण', doubtful: false },
      { key: 'market:kg:toor-dal', value: 174, before: 157, after: 174, unit: 'kg', doubtful: false },
      { key: 'market:pack:lemon', value: 30, doubtful: true },
    ]);
    expect(found).toBe(3);
    const byWeight = readFoundPrices([{ number: 3, price: 8, size: '100 gm' }], itemsToCheck(catalog, NO_PRICES), NO_PRICES);
    expect(byWeight.changes).toMatchObject([{ value: 8, doubtful: true }]);
  });

  test('replace the price book but not typed or billed prices', () => {
    const typed = { 'market:kg:toor-dal': 174 };
    const entry = { name: 'Toor Dal', quantity: '2 kg', catalogItemId: 2 };
    expect(estimateItem(entry, { learned: {}, typed })).toMatchObject({ total: 348, source: 'market' });
    expect(estimateItem(entry, { learned: {}, typed: { ...typed, 2: 100 } })).toMatchObject({ total: 200, source: 'manual' });
    const learned = learnPrices([bill('a', '2026-06-01', [{ itemKey: 'toor-dal', quantity: '1 kg', amount: 160 }])]);
    expect(estimateItem(entry, { learned, typed })).toMatchObject({ total: 320, source: 'bill' });
  });
});
