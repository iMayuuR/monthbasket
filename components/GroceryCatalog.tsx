"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Pencil, Plus, Search, Sparkles, X } from "lucide-react";
import { GroceryItem, MonthlyItem } from "@/types";
import { categoryMarathi, sortCategories } from "@/lib/categories";
import { normalizeName, sameItem } from "@/lib/grocery-data";
import { defaultQuantity } from "@/lib/quantities";
import { AiChange, reviewCatalog, suggestItems } from "@/services/ai";
import { cn, formatRupees, groupBy } from "@/lib/utils";
import AiReviewSheet from "./AiReviewSheet";
import CatalogItemForm from "./CatalogItemForm";
import { ToastMessage } from "./Toast";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface GroceryCatalogProps {
  onClose: () => void;
  monthName: string;
  catalog: GroceryItem[];
  list: MonthlyItem[];
  /** Expected cost of the whole list. */
  listTotal: number;
  /** Expected cost of a catalog item in the given quantity. */
  priceOf: (item: GroceryItem, quantity: string) => number;
  /** Cost of an entry already on the list. */
  totalOf: (entry: MonthlyItem) => number;
  onAdd: (item: GroceryItem, quantity: string) => void;
  onOpenItem: (item: MonthlyItem) => void;
  onRemove: (item: MonthlyItem) => void;
  onSaveItems: (items: GroceryItem[]) => void;
  onDeleteItem: (item: GroceryItem) => void;
  showToast: (toast: ToastMessage) => void;
}

const newDraft = (name: string): GroceryItem => ({
  id: 0,
  marathiName: /[\u0900-\u097F]/.test(name) ? name : "",
  englishName: /[\u0900-\u097F]/.test(name) ? "" : name,
  category: "Other",
});

/** The entry for a catalog item in the month's list. Names cover entries saved with old ids. */
export function findInList(list: MonthlyItem[], item: GroceryItem): MonthlyItem | undefined {
  return (
    list.find((entry) => entry.catalogItemId === item.id) ??
    list.find((entry) => sameItem({ marathiName: entry.marathiName, englishName: entry.name }, item))
  );
}

export default function GroceryCatalog({
  onClose,
  monthName,
  catalog,
  list,
  listTotal,
  priceOf,
  totalOf,
  onAdd,
  onOpenItem,
  onRemove,
  onSaveItems,
  onDeleteItem,
  showToast,
}: GroceryCatalogProps) {
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<GroceryItem | null>(null);
  const [aiMenu, setAiMenu] = useState(false);
  const [aiBusy, setAiBusy] = useState(false);
  const [review, setReview] = useState<{ title: string; changes: AiChange[] } | null>(null);

  const categories = useMemo(() => sortCategories(catalog.map((item) => item.category)), [catalog]);

  // The chosen category can vanish when its last item is moved or deleted.
  useEffect(() => {
    if (category !== "All" && !categories.includes(category)) setCategory("All");
  }, [categories, category]);

  const search = normalizeName(query);
  const visible = catalog.filter((item) =>
    search
      ? normalizeName(item.marathiName).includes(search) || normalizeName(item.englishName).includes(search)
      : category === "All" || item.category === category
  );
  const groups = groupBy(visible, (item) => item.category);

  const runAi = async (kind: "review" | "suggest") => {
    setAiBusy(true);
    try {
      const changes = await (kind === "review" ? reviewCatalog(catalog) : suggestItems(catalog));
      setAiMenu(false);
      if (changes.length === 0) {
        showToast({ text: kind === "review" ? "AI found no mistakes." : "AI found nothing to add." });
      } else {
        setReview({ title: kind === "review" ? "Mistakes AI found" : "Items you may be missing", changes });
      }
    } catch (error) {
      showToast({ text: error instanceof Error ? error.message : "AI is not available right now.", tone: "error" });
    } finally {
      setAiBusy(false);
    }
  };

  const save = (item: GroceryItem) => {
    if (item.id) {
      onSaveItems([item]);
    } else {
      const existing = catalog.find((other) => sameItem(other, item));
      const saved = existing ?? { ...item, id: Date.now() };
      if (!existing) onSaveItems([saved]);
      if (!findInList(list, saved)) onAdd(saved, item.typicalQuantity || defaultQuantity(saved));
      setQuery("");
    }
    setForm(null);
  };

  return (
    <>
      <Sheet
        open
        full
        onClose={onClose}
        title={editing ? "Edit catalog" : "Add items"}
        testId="catalog"
        actions={
          <>
            <Button variant="ghost" size="icon" aria-label="AI help" onClick={() => setAiMenu(true)}>
              <Sparkles className="h-5 w-5" />
            </Button>
            <Button
              variant={editing ? "primary" : "ghost"}
              size="icon"
              aria-label="Edit catalog"
              aria-pressed={editing}
              onClick={() => setEditing(!editing)}
            >
              <Pencil className="h-5 w-5" />
            </Button>
          </>
        }
        footer={
          <div className="flex items-center gap-4">
            <p className="flex-1 leading-tight">
              <span data-testid="catalog-list-count" className="block text-lg font-bold">
                {list.length} {list.length === 1 ? "item" : "items"}
              </span>
              <span className="text-muted">
                in {monthName}
                {list.length > 0 && (
                  <>
                    {" · "}
                    <span data-testid="catalog-list-total" className="whitespace-nowrap font-semibold text-ink">
                      approx {formatRupees(listTotal)}
                    </span>
                  </>
                )}
              </span>
            </p>
            <Button variant="primary" size="lg" onClick={onClose}>
              Done
            </Button>
          </div>
        }
      >
        <div className="sticky top-0 z-10 -mx-4 bg-bg px-4 pb-3 sm:-mx-6 sm:px-6">
          <div className="relative">
            <Search className="absolute left-3.5 top-1/2 h-5 w-5 -translate-y-1/2 text-muted" />
            <input
              type="text"
              inputMode="search"
              aria-label="Search items"
              placeholder="साखर, sugar…"
              className="field pl-11 pr-11"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setQuery("")}
                className="absolute right-0 top-0 flex h-12 w-11 items-center justify-center text-muted"
              >
                <X className="h-5 w-5" />
              </button>
            )}
          </div>
          {!search && (
            <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 sm:-mx-6 sm:px-6">
              {["All", ...categories].map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={name === category}
                  onClick={() => setCategory(name)}
                  className={cn(
                    "h-10 shrink-0 rounded-full px-4 font-semibold",
                    name === category ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"
                  )}
                >
                  {name}
                </button>
              ))}
            </div>
          )}
        </div>

        {sortCategories(Object.keys(groups)).map((name) => (
          <section key={name} className="mb-6">
            <h3 className="mb-1 flex items-baseline gap-2 font-bold">
              {categoryMarathi(name)} <span className="font-normal text-muted">{name}</span>
            </h3>
            <ul className="divide-y divide-line border-y border-line">
              {groups[name].map((item) => {
                const entry = findInList(list, item);
                return (
                  <CatalogRow
                    key={item.id}
                    item={item}
                    entry={entry}
                    price={entry ? totalOf(entry) : priceOf(item, defaultQuantity(item))}
                    editing={editing}
                    onEdit={() => setForm(item)}
                    onAdd={onAdd}
                    onOpenItem={onOpenItem}
                    onRemove={onRemove}
                  />
                );
              })}
            </ul>
          </section>
        ))}

        {visible.length === 0 && (
          <p className="py-6 text-lg text-muted">No item called “{query.trim()}” in the catalog yet.</p>
        )}
        <Button className="w-full" onClick={() => setForm(newDraft(query.trim()))} data-testid="add-custom-item">
          <Plus className="h-5 w-5" /> {search ? `Add “${query.trim()}” as a new item` : "Add a new item"}
        </Button>
      </Sheet>

      <Sheet open={aiMenu} onClose={() => setAiMenu(false)} title="AI help" subtitle="You approve every change.">
        <div className="space-y-3">
          <Button variant="primary" size="lg" className="w-full" disabled={aiBusy} onClick={() => runAi("review")}>
            Find mistakes in the catalog
          </Button>
          <Button size="lg" className="w-full" disabled={aiBusy} onClick={() => runAi("suggest")}>
            Suggest items we forgot
          </Button>
          <p role="status" className="h-6 text-center text-muted">
            {aiBusy && "Asking AI. This can take half a minute."}
          </p>
        </div>
      </Sheet>

      {review && (
        <AiReviewSheet
          {...review}
          onClose={() => setReview(null)}
          onApply={(items) => {
            onSaveItems(items);
            setReview(null);
            showToast({ text: `Saved ${items.length} ${items.length === 1 ? "item" : "items"} in the catalog` });
          }}
        />
      )}

      {form && (
        <CatalogItemForm
          key={form.id}
          item={form}
          onSave={save}
          onClose={() => setForm(null)}
          onDelete={
            form.id
              ? () => {
                  onDeleteItem(form);
                  setForm(null);
                }
              : undefined
          }
        />
      )}
    </>
  );
}

interface CatalogRowProps {
  item: GroceryItem;
  entry?: MonthlyItem;
  price: number;
  editing: boolean;
  onEdit: () => void;
  onAdd: (item: GroceryItem, quantity: string) => void;
  onOpenItem: (item: MonthlyItem) => void;
  onRemove: (item: MonthlyItem) => void;
}

/** One tap adds the usual quantity. A second tap opens the entry to change it. */
function CatalogRow({ item, entry, price, editing, onEdit, onAdd, onOpenItem, onRemove }: CatalogRowProps) {
  const quantity = defaultQuantity(item);
  const onClick = editing ? onEdit : entry ? () => onOpenItem(entry) : () => onAdd(item, quantity);

  const amount = (
    <span className="text-right leading-snug">
      <span className="block">{entry ? entry.quantity : quantity}</span>
      <span data-testid="catalog-price" className="block font-normal text-muted">
        ~{formatRupees(price)}
      </span>
    </span>
  );

  return (
    <li
      data-testid={`catalog-item-${item.id}`}
      className={cn("-mx-2 flex items-stretch rounded-lg px-2", entry && !editing && "bg-accent-soft")}
    >
      <button type="button" onClick={onClick} className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left">
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold leading-snug">{item.marathiName}</span>
          {item.englishName !== item.marathiName && (
            <span className="block leading-snug text-muted">{item.englishName}</span>
          )}
        </span>
        {editing ? (
          <Pencil className="h-5 w-5 shrink-0 text-muted" aria-label="Edit" />
        ) : entry ? (
          <span className="flex shrink-0 items-center gap-1.5 font-semibold text-accent">
            <Check className="h-5 w-5" strokeWidth={3} aria-label={entry.checked ? "Bought" : "In list"} />
            {amount}
          </span>
        ) : (
          <span className="flex shrink-0 items-center gap-1.5 text-muted">
            {amount}
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-accent text-accent-ink">
              <Plus className="h-5 w-5" strokeWidth={2.5} aria-label="Add" />
            </span>
          </span>
        )}
      </button>
      {entry && !editing && (
        <button
          type="button"
          aria-label={`Remove ${item.marathiName}`}
          onClick={() => onRemove(entry)}
          className="flex w-11 shrink-0 items-center justify-center text-muted hover:text-danger"
        >
          <X className="h-5 w-5" />
        </button>
      )}
    </li>
  );
}
