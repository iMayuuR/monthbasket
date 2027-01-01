/**
 * Starting prices in Indian rupees, used until a real bill teaches the app something better.
 *
 * Checked on 31 Dec 2026 against three sources:
 * - bigbasket.com category pages (Oct 2026 copies): what packs really sell for, which is
 *   closest to a Reliance or JioMart shelf. Usually the middle of the brands listed.
 * - Department of Consumer Affairs all-India retail averages, 24 and 29 Dec 2026.
 * - Mumbai retail vegetable and fruit rates of 31 Dec 2026.
 * Items none of them list are approximate shelf prices.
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

export const BOOK: BookEntry[] = [
  // Grains and flours
  // The sack price is what the family pays, Dec 2026.
  { ...loose("rice", 70, 1, "rice|तांदूळ|तांदुळ|चावल|kolam|sona masoori"), perSack: 1900 },
  loose("basmati", 90, 1, "basmati|basmati rice|बासमती|बासमती तांदूळ"),
  loose("rice-flour", 66, 0.5, "rice flour|तांदळाचे पीठ|तांदूळ पीठ"),
  loose("wheat", 45, 1, "wheat|गहू|गेहूं"),
  loose("atta", 48, 1, "atta|wheat flour|whole wheat flour|chakki atta|गव्हाचे पीठ|आटा|कणिक"),
  loose("bajra", 55, 1, "bajra|bajri|pearl millet|बाजरी|बाजरा"),
  loose("jowar", 65, 1, "jowar|jwari|sorghum|ज्वारी|ज्वार"),
  loose("ragi", 75, 1, "ragi|nachni|finger millet|नाचणी"),
  loose("oats", 170, 0.5, "oats|ओट्स"),
  loose("maida", 60, 0.5, "maida|all purpose flour|मैदा"),
  loose("rava", 62, 0.5, "rava|suji|sooji|semolina|रवा|सुजी|साखर रवा"),
  loose("dalia", 72, 0.5, "dalia|broken wheat|दलिया"),
  loose("poha", 85, 0.5, "poha|flattened rice|beaten rice|पोहे|पोहा"),
  loose("murmura", 150, 0.25, "murmura|puffed rice|kurmura|चुरमुरे|मुरमुरे"),
  loose("sabudana", 135, 0.5, "sabudana|sago|साबुदाणा"),
  loose("vermicelli", 100, 0.4, "vermicelli|shevaya|sevai|शेवया"),
  loose("besan", 110, 0.5, "besan|gram flour|बेसन"),

  // Pulses
  loose("toor-dal", 157, 1, "toor dal|tur dal|arhar dal|toor|tur|arhar|pigeon pea|pigeon peas|तूरडाळ|तूर डाळ|तुरडाळ"),
  loose("moong-dal", 150, 0.5, "moong dal|mung dal|green gram|peeled green gram|मुगडाळ|मूगडाळ|मूग डाळ|साल काढलेली मुगडाळ"),
  loose("moong-chilka", 155, 0.5, "moong chilka|moong dal chilka|split green gram|split green moong dal|साल वाली मूगडाळ|सालवाली मूगडाळ"),
  loose("moong", 150, 0.5, "moong|moong whole|green moong|whole green gram|मूग|हिरवे मूग"),
  loose("masoor-dal", 108, 0.5, "masoor|masoor dal|red lentil|red lentils|मसूर|मसूरडाळ|मसूर डाळ"),
  loose("urad-dal", 165, 0.5, "urad|urad dal|udid|black gram|उडीद|उडीदडाळ|उडीद डाळ"),
  loose("chana-dal", 122, 0.5, "chana dal|gram dal|bengal gram|चणाडाळ|चणा डाळ|हरभरा डाळ"),
  loose("chana", 112, 0.5, "chana|kala chana|brown chickpeas|चणे|चणा|हरभरे"),
  loose("chole", 145, 0.5, "chole|kabuli chana|chickpeas|chickpea|छोले|काबुली चणे"),
  loose("rajma", 180, 0.5, "rajma|kidney beans|राजमा"),
  loose("matki", 165, 0.5, "matki|moth beans|moth bean|मटकी"),
  loose("val", 180, 0.5, "val|vaal|field beans|वाल"),
  loose("chawli", 145, 0.5, "chawli|lobia|black eyed peas|cowpea|cowpeas|चवळी"),
  loose("dry-peas", 110, 0.5, "dry peas|dried peas|white peas|vatana|वाटाणे|वाटाणा"),

  // Sugar, salt, spices
  loose("sugar", 61, 1, "sugar|साखर|चीनी"),
  loose("jaggery", 90, 1, "jaggery|gur|jaggery powder|gul|गूळ|गुड"),
  loose("salt", 28, 1, "salt|tata salt|मीठ|नमक"),
  loose("chilli-powder", 500, 0.1, "chilli powder|chili powder|red chilli|spicy mix|mirchi powder|तिखट|मिरची पावडर|लाल तिखट"),
  loose("turmeric", 380, 0.1, "turmeric|turmeric powder|haldi|हळद|हळद पावडर|हल्दी"),
  loose("cumin", 420, 0.1, "cumin|cumin seeds|jeera|जिरे|जिरं|जीरा"),
  loose("mustard", 210, 0.1, "mustard|mustard seeds|rai|राई|मोहरी"),
  loose("coriander-powder", 380, 0.1, "coriander powder|dhania|धणे पावडर|धने पावडर"),
  loose("cardamom", 5400, 0.02, "cardamom|elaichi|velchi|वेलची|वेलदोडे|इलायची"),
  loose("star-anise", 1400, 0.05, "star anise|chakri phool|चक्रीफूल|चक्री फूल|चक्री"),
  loose("cloves", 1750, 0.05, "cloves|laung|लवंग"),
  loose("cinnamon", 1000, 0.05, "cinnamon|dalchini|दालचिनी"),
  loose("pepper", 1400, 0.05, "black pepper|pepper|काळी मिरी|मिरी"),
  loose("whole-spices", 1000, 0.1, "whole spices|khada masala|spices mix|खडा मसाला|खडामसाला|मसाला"),
  loose("garam-masala", 880, 0.1, "garam masala|गरम मसाला|गोडा मसाला|goda masala"),
  loose("pickle-masala", 400, 0.1, "pickle masala|lonche masala|लोणचे मसाला|लोणचेमसाला"),
  loose("hing", 1700, 0.05, "hing|asafoetida|हिंग"),
  loose("fennel", 500, 0.1, "fennel|fennel seeds|saunf|बडीशेप|सौंफ"),
  loose("ajwain", 300, 0.1, "ajwain|carom seeds|ओवा|अजवाइन"),
  loose("sesame", 415, 0.1, "sesame|sesame seeds|til|तीळ|तिळ"),
  loose("baking-soda", 300, 0.1, "baking soda|baking powder|खाण्याचा सोडा|बेकिंग पावडर|बेकिंग सोडा"),

  // Dairy
  loose("milk", 63, 1, "milk|दूध|दुध"),
  loose("milk-powder", 450, 0.5, "milk powder|दूध पावडर|दुध पावडर"),
  loose("ghee", 730, 0.5, "ghee|amul ghee|तूप|तुप|घी"),
  loose("butter", 600, 0.1, "butter|लोणी|बटर|मक्खन"),
  loose("paneer", 475, 0.2, "paneer|पनीर"),
  loose("curd", 90, 0.4, "curd|yogurt|dahi|दही"),
  loose("cheese", 605, 0.2, "cheese|चीज"),

  // Snacks, dry fruit, drinks
  loose("makhana", 1300, 0.1, "makhana|phool makhana|fox nuts|fox nut|मखाणे|मखाना"),
  loose("peanuts", 200, 0.5, "peanuts|peanut|groundnuts|groundnut|शेंगदाणे|मूंगफली"),
  loose("cashew", 1100, 0.1, "cashew|cashews|cashew nuts|kaju|काजू"),
  loose("almonds", 1200, 0.1, "almonds|almond|badam|बदाम"),
  loose("raisins", 750, 0.1, "raisins|kishmish|मनुके|बेदाणे"),
  piece("khari", 60, "khari|puff biscuit|khari biscuit|खारी"),
  piece("biscuits", 30, "biscuit|biscuits|cookies|marie|parle g|बिस्किट|बिस्किटे|बिस्कीट"),
  loose("namkeen", 275, 0.2, "namkeen|farsan|sev|bhujia|फरसाण|शेव"),
  piece("chips", 20, "chips|wafers|वेफर्स"),
  piece("noodles", 80, "noodles|maggi|मॅगी|नूडल्स"),
  piece("bread", 45, "bread|पाव रोटी|ब्रेड"),
  piece("papad", 80, "papad|पापड"),
  loose("pickle", 260, 0.5, "pickle|mango pickle|लोणचे|कैरी लोणचे|कैरीचे लोणचे"),
  piece("ketchup", 110, "ketchup|tomato ketchup|tomato sauce|केचप|सॉस"),
  loose("muesli", 500, 0.5, "muesli|मुसली|म्युसली"),
  loose("tea", 540, 0.25, "tea|tea powder|chai|चहापावडर|चहा पावडर|चहा|चाय"),
  loose("coffee", 3500, 0.05, "coffee|nescafe|bru|कॉफी"),
  piece("glucose", 70, "glucose|glucon d|ग्लुको|ग्लुकोज"),
  piece("coconut", 35, "coconut|नारळ|कोकोनट"),
  loose("dry-coconut", 340, 0.25, "dry coconut|desiccated coconut|copra|खोबरे|सुके खोबरे"),

  // Oils
  loose("oil", 185, 1, "oil|cooking oil|less oil|sunflower oil|refined oil|soyabean oil|तेल|तेल कम|सूर्यफूल तेल"),
  loose("groundnut-oil", 213, 1, "groundnut oil|peanut oil|शेंगदाणा तेल|शेंगदाणे तेल"),
  loose("mustard-oil", 205, 1, "mustard oil|मोहरीचे तेल"),
  loose("vanaspati", 170, 0.5, "vanaspati|dalda|डालडा|वनस्पती"),
  loose("coconut-oil", 540, 0.25, "coconut oil|parachute|खोबरेल|खोबरेल तेल"),

  // Vegetables and fruit
  loose("potato", 35, 1, "potato|potatoes|बटाटा|बटाटे"),
  loose("onion", 45, 1, "onion|onions|कांदा|कांदे"),
  loose("tomato", 36, 1, "tomato|tomatoes|टोमॅटो"),
  loose("garlic", 210, 0.25, "garlic|लसूण"),
  loose("ginger", 195, 0.25, "ginger|आले|आलं"),
  loose("brinjal", 48, 0.5, "brinjal|eggplant|वांगी|वांगे"),
  loose("mango", 400, 0.2, "mango|hapus|alphonso|हापुस|हापूस|आंबा|आंबे"),
  loose("apple", 200, 1, "apple|apples|सफरचंद"),
  piece("banana", 5, "banana|bananas|केळी|केळे"),
  piece("eggs", 7.5, "egg|eggs|अंडी|अंडे"),

  // Personal care and household
  piece("bath-soap", 42, "soap|bath soap|medimix|medi mix|lux|dettol soap|साबण|डेटॉल साबण|मेडिमिक्स|मेडीमिक्स"),
  piece("toothpaste", 110, "toothpaste|colgate|कोलगेट|टूथपेस्ट"),
  piece("toothbrush", 30, "toothbrush|टूथब्रश"),
  piece("shampoo", 180, "shampoo|शॅम्पू|शाम्पू"),
  piece("handwash", 95, "handwash|hand wash|हॅन्डवॉश|हँडवॉश"),
  piece("hair-colour", 45, "hair colour|hair color|hair dye|indica|indica easy black|इंडिका|इंडिका ईझी ब्लॅक"),
  loose("detergent", 90, 1, "detergent|detergent powder|washing powder|wheel|wheel powder|व्हील पावडर|व्हीलपावडर|कपडे धुण्याची पावडर"),
  piece("washing-soap", 25, "washing soap|laundry soap|detergent bar|rin|कपडे साबण|कपड्याचा साबण"),
  piece("fabric-conditioner", 65, "comfort|fabric conditioner|fabric softener|कम्फर्ट"),
  piece("dish-bar", 22, "vim bar|vim|dishwash bar|bimbark|विमबार|विम बार|बिमबार"),
  piece("dish-liquid", 125, "vim liquid|dishwash liquid|dishwash|भांडी लिक्विड"),
  piece("toilet-cleaner", 110, "harpic|toilet cleaner|हार्पिक"),
  piece("floor-cleaner", 110, "floor cleaner|lizol|phenyl|लायझॉल|फिनाईल"),
  piece("broom", 160, "broom|jhadu|झाडू"),
  piece("insect-spray", 210, "hit|mosquito spray|insect spray|हिट"),
  piece("mosquito-repellent", 75, "good knight|all out|mosquito repellent|गुडनाईट"),
  piece("incense", 50, "agarbatti|incense|अगरबत्ती"),
  piece("matchbox", 15, "matchbox|काडेपेटी|माचिस"),
  piece("camphor", 60, "camphor|kapur|कापूर"),
  piece("cotton-wicks", 37, "cotton wicks|फुलवाती|वाती"),

  // Added Dec 2026
  loose("idli-rava", 62, 1, "idli rava|इडली रवा"),
  loose("corn-flour", 140, 0.1, "corn flour|cornflour|कॉर्नफ्लॉवर|कॉर्न फ्लोअर"),
  loose("corn-flakes", 400, 0.5, "corn flakes|cornflakes|कॉर्नफ्लेक्स"),
  loose("bhagar", 150, 0.5, "bhagar|vari|samo|barnyard millet|वरई|भगर|वरी"),
  loose("rajgira", 180, 0.5, "rajgira|amaranth|rajgira flour|राजगिरा|राजगिरा पीठ"),
  loose("masoor", 125, 0.5, "whole masoor|akkha masoor|अख्खा मसूर"),
  loose("green-peas-dry", 125, 0.5, "dry green peas|हिरवे वाटाणे"),
  loose("kulith", 150, 0.5, "kulith|horse gram|कुळीथ|हुलगे"),
  loose("soya-chunks", 175, 0.2, "soya chunks|soya|सोयाबीन वडी|सोया चंक्स"),
  loose("soybean", 150, 0.5, "soybean|soybeans|soya bean|सोयाबीन|सोयापीठ"),
  loose("roasted-chana", 190, 0.2, "roasted chana|futana|phutana|फुटाणे"),
  loose("dalwa", 150, 0.5, "dalwa|roasted gram|fried gram|डाळवं|डाळवे|पंढरपुरी डाळ"),
  loose("rock-salt", 65, 1, "rock salt|sendha namak|सैंधव मीठ|सेंधा नमक"),
  loose("tamarind", 260, 0.2, "tamarind|imli|चिंच"),
  loose("fenugreek", 180, 0.1, "fenugreek|fenugreek seeds|methi seeds|मेथी दाणे|मेथीदाणे"),
  loose("dry-chilli", 680, 0.1, "dry red chilli|dried red chilli|सुकी मिरची|लाल मिरची"),
  loose("coriander-seeds", 320, 0.2, "coriander seeds|dhane|धणे|धने"),
  loose("poppy", 2300, 0.05, "poppy seeds|khas khas|khus khus|खसखस"),
  loose("bay-leaf", 600, 0.05, "bay leaf|tej patta|तमालपत्र"),
  loose("kasuri-methi", 700, 0.05, "kasuri methi|कसुरी मेथी"),
  loose("cumin-powder", 800, 0.1, "cumin powder|jeera powder|जिरे पावडर"),
  loose("pav-bhaji-masala", 780, 0.1, "pav bhaji masala|पावभाजी मसाला"),
  loose("sambar-masala", 780, 0.1, "sambar masala|sambhar masala|सांबार मसाला"),
  loose("chole-masala", 860, 0.1, "chole masala|chhole masala|छोले मसाला"),
  loose("chicken-masala", 820, 0.1, "chicken masala|चिकन मसाला"),
  loose("kitchen-king", 860, 0.1, "kitchen king|kitchen king masala|किचन किंग मसाला"),
  loose("chaat-masala", 750, 0.1, "chaat masala|chat masala|चाट मसाला"),
  loose("tea-masala", 1320, 0.05, "tea masala|chai masala|चहा मसाला"),
  loose("buttermilk", 65, 1, "buttermilk|chaas|ताक"),
  loose("cream", 249, 0.25, "fresh cream|cream|फ्रेश क्रीम|साय"),
  loose("shrikhand", 300, 0.5, "shrikhand|श्रीखंड"),
  loose("condensed-milk", 330, 0.4, "condensed milk|milkmaid|कंडेन्स्ड मिल्क"),
  loose("pista", 2050, 0.1, "pista|pistachio|pistachios|पिस्ता"),
  loose("walnuts", 1500, 0.1, "walnut|walnuts|akhrot|अक्रोड"),
  loose("dates", 300, 0.5, "dates|khajur|खजूर"),
  piece("rusk", 45, "rusk|toast|टोस्ट"),
  loose("jam", 280, 0.5, "jam|fruit jam|जॅम"),
  loose("honey", 400, 0.25, "honey|मध"),
  piece("chocolate", 40, "chocolate|dairy milk|चॉकलेट"),
  piece("pasta", 35, "pasta|macaroni|पास्ता"),
  loose("frozen-peas", 190, 0.5, "frozen peas|frozen green peas|फ्रोझन मटार"),
  loose("health-drink", 420, 0.5, "health drink|bournvita|horlicks|बोर्नव्हिटा|हॉर्लिक्स"),
  loose("sharbat", 220, 0.75, "sharbat|rooh afza|squash|सरबत"),
  loose("cold-drink", 38, 2.25, "cold drink|soft drink|thums up|coca cola|sprite|pepsi|कोल्ड ड्रिंक"),
  loose("sesame-oil", 290, 1, "sesame oil|gingelly oil|til oil|तिळाचे तेल|तीळ तेल"),

  loose("green-chilli", 85, 0.1, "green chilli|green chillies|मिरची|हिरवी मिरची"),
  piece("coriander-leaves", 15, "coriander leaves|fresh coriander|कोथिंबीर"),
  piece("curry-leaves", 10, "curry leaves|कढीपत्ता"),
  piece("spinach", 20, "spinach|palak|पालक"),
  piece("methi-leaves", 20, "fenugreek leaves|methi leaves|मेथी"),
  piece("lemon", 6, "lemon|lemons|lime|लिंबू|लिंबे"),
  loose("cauliflower", 52, 0.7, "cauliflower|फुलकोबी|फ्लॉवर|कॉलर"),
  loose("cabbage", 44, 0.8, "cabbage|कोबी"),
  loose("okra", 50, 0.5, "okra|ladies finger|bhindi|भेंडी"),
  loose("capsicum", 76, 0.25, "capsicum|ढोबळी मिरची|शिमला मिरची"),
  loose("carrot", 56, 0.5, "carrot|carrots|गाजर"),
  loose("cucumber", 41, 0.5, "cucumber|काकडी"),
  loose("beetroot", 52, 0.5, "beetroot|बीट"),
  loose("green-peas", 90, 0.5, "green peas|मटार"),
  loose("french-beans", 96, 0.25, "french beans|फरसबी"),
  loose("bottle-gourd", 45, 0.7, "bottle gourd|dudhi|दुधी"),
  loose("bitter-gourd", 57, 0.5, "bitter gourd|karela|कारले|कारली"),
  loose("drumstick", 78, 0.25, "drumstick|drumsticks|शेवगा"),
  loose("sweet-potato", 52, 0.5, "sweet potato|sweet potatoes|रताळे|रताळी"),
  loose("orange", 80, 1, "orange|oranges|संत्रे|संत्री"),
  loose("sweet-lime", 70, 1, "sweet lime|mosambi|मोसंबी"),
  loose("pomegranate", 150, 0.25, "pomegranate|डाळिंब"),
  loose("grapes", 100, 0.5, "grapes|द्राक्षे|द्राक्ष"),
  loose("papaya", 70, 1, "papaya|पपई"),
  loose("guava", 80, 0.25, "guava|पेरू"),
  loose("watermelon", 28, 2.5, "watermelon|कलिंगड"),

  loose("antiseptic", 560, 0.25, "dettol|savlon|antiseptic|antiseptic liquid|dettol antiseptic liquid|डेटॉल|सॅव्हलॉन"),
  piece("sanitary-pads", 100, "sanitary pads|whisper|stayfree|सॅनिटरी पॅड"),
  piece("hair-oil", 110, "hair oil|केसांचे तेल"),
  piece("face-wash", 130, "face wash|फेसवॉश"),
  piece("talcum-powder", 110, "talcum powder|ponds|टाल्कम पावडर"),
  piece("body-lotion", 200, "body lotion|vaseline|बॉडी लोशन"),
  piece("razor", 25, "razor|shaving razor|रेझर"),
  loose("surf-excel", 135, 1, "surf excel|surf|सर्फ एक्सेल|सर्फ"),
  loose("liquid-detergent", 150, 1, "liquid detergent|detergent liquid|लिक्विड डिटर्जंट"),
  piece("scrubber", 20, "scrubber|scrub pad|scotch brite|घासणी|स्क्रबर"),
  piece("glass-cleaner", 120, "glass cleaner|colin|कॉलिन"),
  piece("bathroom-cleaner", 100, "bathroom cleaner|बाथरूम क्लीनर"),
  piece("garbage-bags", 65, "garbage bags|dustbin bags|कचऱ्याच्या पिशव्या"),
  piece("foil", 120, "aluminium foil|foil|फॉइल पेपर"),
  piece("tissue", 45, "tissue|tissue paper|paper napkins|टिश्यू पेपर"),
  piece("dhoop", 45, "dhoop|धूप"),
  loose("lamp-oil", 210, 1, "lamp oil|pooja oil|दिव्याचे तेल"),
  piece("battery", 20, "battery|batteries|cell|बॅटरी|सेल"),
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
