import { GroceryItem } from "@/types";

type Row = [id: number, marathi: string, english: string, category: string, typical: string];

/**
 * Items every household starts with. Saved prices and lists point at these ids, so never reuse one.
 * Ids from 900001 up are clear of the small ids that older AI-made catalogs used.
 */
const ROWS: Row[] = [
  [1, "तांदूळ", "Rice", "Grains", "5 kg"],
  [9, "गहू", "Wheat", "Grains", "5 kg"],
  [7, "ज्वारी", "Jowar", "Grains", "250 gm"],
  [6, "बाजरी", "Bajra", "Grains", "250 gm"],
  [12, "पोहे", "Poha", "Grains", "500 gm"],
  [11, "पातळ पोहे", "Thin Poha", "Grains", "500 gm"],
  [15, "रवा", "Rava (Semolina)", "Grains", "500 gm"],
  [13, "मैदा", "Maida", "Grains", "500 gm"],
  [19, "बेसन", "Besan", "Grains", "500 gm"],
  [10, "ओट्स", "Oats", "Grains", "500 gm"],
  [900001, "मुसली", "Muesli", "Grains", "1 packet"],

  [2, "तूरडाळ", "Toor Dal", "Pulses", "1 kg"],
  [3, "मूगडाळ", "Moong Dal", "Pulses", "500 gm"],
  [4, "सालवाली मूगडाळ", "Split Green Moong Dal", "Pulses", "500 gm"],
  [900002, "चणाडाळ", "Chana Dal", "Pulses", "500 gm"],
  [900003, "मूग", "Whole Moong", "Pulses", "500 gm"],
  [900004, "मटकी", "Matki (Moth Beans)", "Pulses", "500 gm"],
  [900005, "वाल", "Val (Field Beans)", "Pulses", "500 gm"],
  [900006, "चणे", "Brown Chana", "Pulses", "500 gm"],
  [900007, "छोले", "Kabuli Chana", "Pulses", "500 gm"],

  [900008, "साखर", "Sugar", "Spices", "2 kg"],
  [17, "मीठ", "Salt", "Spices", "1 kg"],
  [20, "तिखट", "Red Chilli Powder", "Spices", "100 gm"],
  [30, "हळद पावडर", "Turmeric Powder", "Spices", "100 gm"],
  [18, "हिंग", "Hing (Asafoetida)", "Spices", "1 box"],
  [900009, "जिरे", "Cumin Seeds", "Spices", "100 gm"],
  [900010, "राई", "Mustard Seeds", "Spices", "100 gm"],
  [900011, "वेलची", "Cardamom", "Spices", "50 gm"],
  [900012, "खडा मसाला", "Whole Spices", "Spices", "100 gm"],
  [900013, "चक्रीफूल", "Star Anise", "Spices", "50 gm"],
  [900014, "लोणचे मसाला", "Pickle Masala", "Spices", "100 gm"],

  [31, "तेल", "Cooking Oil", "Oils", "5 litre"],
  [900015, "खोबरेल तेल", "Coconut Oil", "Oils", "500 ml"],
  [900016, "डालडा", "Dalda (Vanaspati)", "Oils", "500 gm"],

  [21, "तूप", "Ghee", "Dairy", "500 ml"],
  [28, "दूध", "Milk", "Dairy", "1 litre"],
  [24, "दूध पावडर", "Milk Powder", "Dairy", "500 gm"],

  [8, "मखाणे", "Makhana", "Snacks", "100 gm"],
  [16, "शेंगदाणे", "Peanuts", "Snacks", "500 gm"],
  [32, "बिस्किट", "Biscuits", "Snacks", "1 packet"],
  [5, "खारी", "Khari (Puff Biscuit)", "Snacks", "1 packet"],
  [22, "खोबरे", "Dry Coconut", "Snacks", "250 gm"],
  [900017, "कैरी लोणचे", "Mango Pickle", "Snacks", "1 bottle"],

  [14, "चहा पावडर", "Tea Powder", "Beverages", "1 packet"],
  [23, "कॉफी", "Coffee", "Beverages", "100 gm"],
  [27, "ग्लुको", "Glucose", "Beverages", "1 packet"],

  [29, "हापूस आंबा", "Alphonso Mango", "Fruits", "1 dozen"],

  [26, "मेडिमिक्स", "Medimix Soap", "Personal Care", "1 packet"],
  [900018, "कोलगेट", "Colgate Toothpaste", "Personal Care", "1 piece"],
  [900019, "हँडवॉश", "Handwash", "Personal Care", "1 piece"],
  [900020, "इंडिका ईझी ब्लॅक", "Indica Easy Hair Colour (Black)", "Personal Care", "2 packets"],

  [25, "विम बार", "Vim Bar", "Household", "4 pieces"],
  [900021, "व्हील पावडर", "Wheel Detergent Powder", "Household", "1 kg"],
  [900022, "कम्फर्ट", "Comfort Fabric Conditioner", "Household", "4 pieces"],
  [900023, "कपडे साबण", "Laundry Soap", "Household", "4 pieces"],
  [900024, "हार्पिक", "Harpic", "Household", "2 bottles"],
  [900025, "हिट", "HIT Insect Spray", "Household", "1 piece"],
  [900026, "झाडू", "Broom", "Household", "1 piece"],
];

export const BASE_GROCERY_ITEMS: GroceryItem[] = ROWS.map(
  ([id, marathiName, englishName, category, typicalQuantity]) => ({
    id,
    marathiName,
    englishName,
    category,
    typicalQuantity,
  })
);

/** Names built-in items had in earlier versions, so that old copies are recognised as the same item. */
export const LEGACY_BASE_NAMES: Record<string, number> = {
  "मुगडाळ": 3,
  "साल काढलेली मुगडाळ": 4,
  "classic लहान पोहे": 11,
  "चहापावडर - 2": 14,
  "साखर रवा - अर्धा": 15,
  "मीठ - 1 kg": 17,
  "हिंग - 1": 18,
  "बेसन - अर्धा": 19,
  "तिखट - 100 gm": 20,
  "तूप - 1": 21,
  "कोकोनट": 22,
  "दुध पावडर - 4 kg": 24,
  "बिमबार": 25,
  "ग्लुको - 2": 27,
  "दूध - 1": 28,
  "हापुस": 29,
  "तेल कम": 31,
};
