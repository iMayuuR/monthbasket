/**
 * Starting prices, used until a real bill teaches the app something better.
 *
 * Staples follow the all-India retail averages published by the Department of
 * Consumer Affairs (fcainfoweb.nic.in, 22 Dec 2026), nudged up to supermarket
 * packs using bigbasket's listed prices. Toor, urad and chana dal are Mumbai
 * retail prices reported on 29 Nov 2026. Branded and household items are
 * approximate shelf prices.
 */

export interface UnitPrice {
  /** ₹ per kg or per litre. */
  perBase?: number;
  /** ₹ per pack or piece. */
  perPack?: number;
  /** Size of one pack in kg or litres. */
  pack?: number;
  /** ₹ per गोण (sack). */
  perSack?: number;
}

interface BookEntry extends UnitPrice {
  key: string;
  aliases: string[];
}

/** Sold by weight or volume. `pack` is what "1" means when no unit is written. */
const loose = (key: string, perBase: number, pack: number, aliases: string): BookEntry => ({
  key, perBase, pack, aliases: aliases.split("|"),
});

/** Sold by the piece. */
const piece = (key: string, perPack: number, aliases: string): BookEntry => ({
  key, perPack, aliases: aliases.split("|"),
});

const BOOK: BookEntry[] = [
  // Grains and flours
  // The sack price is what the family pays, Dec 2026.
  { ...loose("rice", 60, 1, "rice|तांदूळ|तांदुळ|चावल|kolam|sona masoori"), perSack: 1900 },
  loose("basmati", 130, 1, "basmati|basmati rice|बासमती|बासमती तांदूळ"),
  loose("rice-flour", 60, 0.5, "rice flour|तांदळाचे पीठ|तांदूळ पीठ"),
  loose("wheat", 38, 1, "wheat|गहू|गेहूं"),
  loose("atta", 45, 1, "atta|wheat flour|whole wheat flour|chakki atta|गव्हाचे पीठ|आटा|कणिक"),
  loose("bajra", 42, 1, "bajra|bajri|pearl millet|बाजरी|बाजरा"),
  loose("jowar", 55, 1, "jowar|jwari|sorghum|ज्वारी|ज्वार"),
  loose("ragi", 60, 1, "ragi|nachni|finger millet|नाचणी"),
  loose("oats", 200, 0.5, "oats|ओट्स"),
  loose("maida", 45, 0.5, "maida|all purpose flour|मैदा"),
  loose("rava", 50, 0.5, "rava|suji|sooji|semolina|रवा|सुजी|साखर रवा"),
  loose("dalia", 78, 0.5, "dalia|broken wheat|दलिया"),
  loose("poha", 65, 0.5, "poha|flattened rice|beaten rice|पोहे|पोहा"),
  loose("murmura", 90, 0.25, "murmura|puffed rice|kurmura|चुरमुरे|मुरमुरे"),
  loose("sabudana", 120, 0.5, "sabudana|sago|साबुदाणा"),
  loose("vermicelli", 100, 0.4, "vermicelli|shevaya|sevai|शेवया"),
  loose("besan", 102, 0.5, "besan|gram flour|बेसन"),

  // Pulses
  loose("toor-dal", 157, 1, "toor dal|tur dal|arhar dal|toor|tur|arhar|pigeon pea|pigeon peas|तूरडाळ|तूर डाळ|तुरडाळ"),
  loose("moong-dal", 130, 0.5, "moong dal|mung dal|green gram|peeled green gram|मुगडाळ|मूगडाळ|मूग डाळ|साल काढलेली मुगडाळ"),
  loose("moong-chilka", 135, 0.5, "moong chilka|moong dal chilka|split green gram|split green moong dal|साल वाली मूगडाळ|सालवाली मूगडाळ"),
  loose("moong", 145, 0.5, "moong|moong whole|green moong|whole green gram|मूग|हिरवे मूग"),
  loose("masoor-dal", 98, 0.5, "masoor|masoor dal|red lentil|red lentils|मसूर|मसूरडाळ|मसूर डाळ"),
  loose("urad-dal", 155, 0.5, "urad|urad dal|udid|black gram|उडीद|उडीदडाळ|उडीद डाळ"),
  loose("chana-dal", 117, 0.5, "chana dal|gram dal|bengal gram|चणाडाळ|चणा डाळ|हरभरा डाळ"),
  loose("chana", 100, 0.5, "chana|kala chana|brown chickpeas|चणे|चणा|हरभरे"),
  loose("chole", 180, 0.5, "chole|kabuli chana|chickpeas|chickpea|छोले|काबुली चणे"),
  loose("rajma", 200, 0.5, "rajma|kidney beans|राजमा"),
  loose("matki", 160, 0.5, "matki|moth beans|moth bean|मटकी"),
  loose("val", 200, 0.5, "val|vaal|field beans|वाल"),
  loose("chawli", 180, 0.5, "chawli|lobia|black eyed peas|cowpea|cowpeas|चवळी"),
  loose("dry-peas", 140, 0.5, "dry peas|dried peas|white peas|vatana|वाटाणे|वाटाणा"),

  // Sugar, salt, spices
  loose("sugar", 61, 1, "sugar|साखर|चीनी"),
  loose("jaggery", 68, 1, "jaggery|gur|gul|गूळ|गुड"),
  loose("salt", 28, 1, "salt|tata salt|मीठ|नमक"),
  loose("chilli-powder", 400, 0.1, "chilli powder|chili powder|red chilli|spicy mix|mirchi powder|तिखट|मिरची पावडर|लाल तिखट"),
  loose("turmeric", 280, 0.1, "turmeric|turmeric powder|haldi|हळद|हळद पावडर|हल्दी"),
  loose("cumin", 450, 0.1, "cumin|cumin seeds|jeera|जिरे|जिरं|जीरा"),
  loose("mustard", 200, 0.1, "mustard|mustard seeds|rai|राई|मोहरी"),
  loose("coriander-powder", 320, 0.1, "coriander powder|coriander seeds|dhania|धणे|धणे पावडर|धने पावडर"),
  loose("cardamom", 6000, 0.02, "cardamom|elaichi|velchi|वेलची|वेलदोडे|इलायची"),
  loose("star-anise", 1400, 0.05, "star anise|chakri phool|चक्रीफूल|चक्री फूल|चक्री"),
  loose("cloves", 1800, 0.05, "cloves|laung|लवंग"),
  loose("cinnamon", 1000, 0.05, "cinnamon|dalchini|दालचिनी"),
  loose("pepper", 1200, 0.05, "black pepper|pepper|काळी मिरी|मिरी"),
  loose("whole-spices", 1000, 0.1, "whole spices|khada masala|spices mix|खडा मसाला|खडामसाला|मसाला"),
  loose("garam-masala", 800, 0.1, "garam masala|गरम मसाला|गोडा मसाला|goda masala"),
  loose("pickle-masala", 400, 0.1, "pickle masala|lonche masala|लोणचे मसाला|लोणचेमसाला"),
  loose("hing", 1800, 0.05, "hing|asafoetida|हिंग"),
  loose("fennel", 500, 0.1, "fennel|fennel seeds|saunf|बडीशेप|सौंफ"),
  loose("ajwain", 500, 0.1, "ajwain|carom seeds|ओवा|अजवाइन"),
  loose("sesame", 260, 0.1, "sesame|sesame seeds|til|तीळ|तिळ"),
  loose("baking-soda", 300, 0.1, "baking soda|baking powder|खाण्याचा सोडा|बेकिंग पावडर|बेकिंग सोडा"),

  // Dairy
  loose("milk", 63, 1, "milk|दूध|दुध"),
  loose("milk-powder", 450, 0.5, "milk powder|दूध पावडर|दुध पावडर"),
  loose("ghee", 650, 0.5, "ghee|amul ghee|तूप|तुप|घी"),
  loose("butter", 580, 0.1, "butter|लोणी|बटर|मक्खन"),
  loose("paneer", 475, 0.2, "paneer|पनीर"),
  loose("curd", 90, 0.4, "curd|yogurt|dahi|दही"),
  loose("cheese", 600, 0.2, "cheese|चीज"),

  // Snacks, dry fruit, drinks
  loose("makhana", 910, 0.1, "makhana|phool makhana|fox nuts|fox nut|मखाणे|मखाना"),
  loose("peanuts", 190, 0.5, "peanuts|peanut|groundnuts|groundnut|शेंगदाणे|मूंगफली"),
  loose("cashew", 1100, 0.1, "cashew|cashews|cashew nuts|kaju|काजू"),
  loose("almonds", 1100, 0.1, "almonds|almond|badam|बदाम"),
  loose("raisins", 600, 0.1, "raisins|kishmish|मनुके|बेदाणे"),
  piece("khari", 60, "khari|puff biscuit|khari biscuit|खारी"),
  piece("biscuits", 30, "biscuit|biscuits|cookies|marie|parle g|बिस्किट|बिस्किटे|बिस्कीट"),
  loose("namkeen", 260, 0.2, "namkeen|farsan|sev|bhujia|फरसाण|शेव"),
  piece("chips", 20, "chips|wafers|वेफर्स"),
  piece("noodles", 60, "noodles|maggi|pasta|मॅगी|नूडल्स"),
  piece("bread", 45, "bread|पाव रोटी|ब्रेड"),
  piece("papad", 80, "papad|पापड"),
  loose("pickle", 260, 0.5, "pickle|mango pickle|लोणचे|कैरी लोणचे|कैरीचे लोणचे"),
  piece("ketchup", 110, "ketchup|tomato ketchup|tomato sauce|केचप|सॉस"),
  loose("muesli", 700, 0.5, "muesli|मुसली|म्युसली"),
  loose("tea", 520, 0.25, "tea|tea powder|chai|चहापावडर|चहा पावडर|चहा|चाय"),
  loose("coffee", 4000, 0.05, "coffee|nescafe|bru|कॉफी"),
  piece("glucose", 70, "glucose|glucon d|ग्लुको|ग्लुकोज"),
  piece("coconut", 35, "coconut|नारळ|कोकोनट"),
  loose("dry-coconut", 340, 0.25, "dry coconut|desiccated coconut|copra|खोबरे|सुके खोबरे"),

  // Oils
  loose("oil", 190, 1, "oil|cooking oil|less oil|sunflower oil|refined oil|soyabean oil|तेल|तेल कम|सूर्यफूल तेल"),
  loose("groundnut-oil", 213, 1, "groundnut oil|peanut oil|शेंगदाणा तेल|शेंगदाणे तेल"),
  loose("mustard-oil", 225, 1, "mustard oil|मोहरीचे तेल"),
  loose("vanaspati", 170, 0.5, "vanaspati|dalda|डालडा|वनस्पती"),
  loose("coconut-oil", 550, 0.25, "coconut oil|parachute|hair oil|खोबरेल|खोबरेल तेल"),

  // Vegetables and fruit
  loose("potato", 25, 1, "potato|potatoes|बटाटा|बटाटे"),
  loose("onion", 44, 1, "onion|onions|कांदा|कांदे"),
  loose("tomato", 35, 1, "tomato|tomatoes|टोमॅटो"),
  loose("garlic", 180, 0.25, "garlic|लसूण"),
  loose("ginger", 120, 0.25, "ginger|आले|आलं"),
  loose("brinjal", 45, 0.5, "brinjal|eggplant|वांगी|वांगे"),
  loose("mango", 400, 0.2, "mango|hapus|alphonso|हापुस|हापूस|आंबा|आंबे"),
  loose("apple", 180, 1, "apple|apples|सफरचंद"),
  piece("banana", 5, "banana|bananas|केळी|केळे"),
  piece("eggs", 7.5, "egg|eggs|अंडी|अंडे"),

  // Personal care and household
  piece("bath-soap", 42, "soap|bath soap|medimix|medi mix|lux|dettol soap|साबण|मेडिमिक्स|मेडीमिक्स"),
  piece("toothpaste", 110, "toothpaste|colgate|कोलगेट|टूथपेस्ट"),
  piece("toothbrush", 40, "toothbrush|टूथब्रश"),
  piece("shampoo", 180, "shampoo|शॅम्पू|शाम्पू"),
  piece("handwash", 99, "handwash|hand wash|हॅन्डवॉश|हँडवॉश"),
  piece("hair-colour", 45, "hair colour|hair color|hair dye|indica|indica easy black|इंडिका|इंडिका ईझी ब्लॅक"),
  loose("detergent", 84, 1, "detergent|detergent powder|washing powder|wheel|wheel powder|व्हील पावडर|व्हीलपावडर|कपडे धुण्याची पावडर"),
  piece("washing-soap", 25, "washing soap|laundry soap|detergent bar|rin|कपडे साबण|कपड्याचा साबण"),
  piece("fabric-conditioner", 65, "comfort|fabric conditioner|fabric softener|कम्फर्ट"),
  piece("dish-bar", 20, "vim bar|vim|dishwash bar|bimbark|विमबार|विम बार|बिमबार"),
  piece("dish-liquid", 110, "vim liquid|dishwash liquid|dishwash|भांडी लिक्विड"),
  piece("toilet-cleaner", 105, "harpic|toilet cleaner|हार्पिक"),
  piece("floor-cleaner", 115, "floor cleaner|lizol|phenyl|लायझॉल|फिनाईल"),
  piece("broom", 160, "broom|jhadu|झाडू"),
  piece("insect-spray", 210, "hit|mosquito spray|insect spray|हिट"),
  piece("mosquito-repellent", 85, "good knight|all out|mosquito repellent|गुडनाईट"),
  piece("incense", 55, "agarbatti|incense|अगरबत्ती"),
  piece("matchbox", 20, "matchbox|काडेपेटी|माचिस"),
  piece("camphor", 60, "camphor|kapur|कापूर"),
  piece("cotton-wicks", 30, "cotton wicks|फुलवाती|वाती"),
];

/** Rough guesses for things the book has never heard of. */
const CATEGORY_DEFAULTS: Record<string, UnitPrice> = {
  Grains: { perBase: 60, pack: 1 },
  Pulses: { perBase: 140, pack: 0.5 },
  Spices: { perBase: 500, pack: 0.1 },
  Dairy: { perBase: 250, pack: 0.5 },
  Snacks: { perBase: 300, pack: 0.2 },
  Beverages: { perBase: 400, pack: 0.25 },
  Oils: { perBase: 200, pack: 1 },
  Vegetables: { perBase: 50, pack: 0.5 },
  Fruits: { perBase: 120, pack: 1 },
  "Personal Care": { perPack: 100, pack: 0.2 },
  Household: { perPack: 100, pack: 0.5 },
};

const FALLBACK: UnitPrice = { perPack: 80, pack: 0.5 };

export const normalizeName = (name: string) =>
  name
    .toLowerCase()
    .normalize("NFC")
    // Handwriting and typing mix up short and long vowel signs.
    .replace(/ी/g, "ि")
    .replace(/ू/g, "ु")
    .replace(/ँ/g, "ं")
    .replace(/[^\p{L}\p{M}\d]+/gu, " ")
    .trim();

const ALIASES = BOOK.flatMap((entry) =>
  entry.aliases.map((alias) => ({ alias: normalizeName(alias), entry }))
);

function findInName(name?: string): BookEntry | undefined {
  if (!name) return undefined;
  const text = ` ${normalizeName(name)} `;
  let best: { score: number; entry: BookEntry } | undefined;
  for (const { alias, entry } of ALIASES) {
    const position = text.lastIndexOf(` ${alias} `);
    if (position === -1) continue;
    // The longest phrase wins ("coconut oil" over "coconut"). On a tie the
    // later word does, because English puts the noun last ("milk biscuit").
    const score = alias.split(" ").length * 10000 + alias.length * 100 + position;
    if (!best || score > best.score) best = { score, entry };
  }
  return best?.entry;
}

export interface NamedItem {
  name?: string;
  englishName?: string;
  marathiName?: string;
  category?: string;
}

/** Mummy's Marathi name is the one the family trusts, so it is tried first. */
export const findInBook = (item: NamedItem): BookEntry | undefined =>
  findInName(item.marathiName) ?? findInName(item.name ?? item.englishName);

/** Stable identity for price memory. Catalog ids change, names do not. */
export const priceKey = (item: NamedItem): string =>
  findInBook(item)?.key ??
  `name:${normalizeName(item.name || item.englishName || item.marathiName || "")}`;

export const categoryPrice = (category?: string): UnitPrice =>
  CATEGORY_DEFAULTS[category ?? ""] ?? FALLBACK;
