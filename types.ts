export type Category = string;

export interface GroceryItem {
  id: number;
  marathiName: string;
  englishName: string;
  category: Category;
  typicalQuantity?: string;
  suggestedQuantities?: string[];
}

/** A user's change to the catalog: a new item, an edited built-in item, or a hidden one. */
export interface CatalogEntry extends GroceryItem {
  hidden?: boolean;
}

export type CatalogOverlay = Record<string, CatalogEntry>;

export interface MonthlyItem {
  id: number; // unique per list entry
  catalogItemId?: number;
  marathiName: string;
  name: string; // English name
  category?: Category;
  quantity?: string;
  price?: number; // typed by the person: rupees per kg, litre or piece
  checked: boolean;
  addedAt: string;
}

export interface MonthData {
  items: MonthlyItem[];
  totalBudget?: number;
}

/** Cost of a whole entry in rupees, or undefined when no price is known. */
export type TotalOf = (item: MonthlyItem) => number | undefined;

export type MonthlyLists = Record<string, MonthData>;
