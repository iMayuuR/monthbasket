"use client";

import { FormEvent, useState } from "react";
import { Sparkles, Trash2 } from "lucide-react";
import { GroceryItem } from "@/types";
import { CATEGORIES } from "@/lib/categories";
import { describeItem } from "@/services/ai";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface CatalogItemFormProps {
  /** An existing item to edit, or a draft with id 0 for a new one. */
  item: GroceryItem;
  onSave: (item: GroceryItem) => void;
  onDelete?: () => void;
  onClose: () => void;
}

export default function CatalogItemForm({ item, onSave, onDelete, onClose }: CatalogItemFormProps) {
  const [draft, setDraft] = useState(item);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const name = draft.marathiName.trim() || draft.englishName.trim();

  const set = (changes: Partial<GroceryItem>) => setDraft((prev) => ({ ...prev, ...changes }));

  const fillWithAi = async () => {
    setBusy(true);
    setError("");
    try {
      const details = await describeItem([draft.marathiName, draft.englishName].filter(Boolean).join(" / "));
      set(details);
    } catch (e) {
      setError(e instanceof Error ? e.message : "AI is not available right now.");
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSave({
      ...draft,
      marathiName: draft.marathiName.trim() || name,
      englishName: draft.englishName.trim() || name,
      typicalQuantity: draft.typicalQuantity?.trim() || undefined,
    });
  };

  return (
    <Sheet open onClose={onClose} title={item.id ? "Edit item" : "New item"} testId="item-form">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label htmlFor="marathi-name" className="mb-1.5 block font-semibold">
            Marathi name
          </label>
          <input
            id="marathi-name"
            lang="mr"
            className="field"
            value={draft.marathiName}
            onChange={(event) => set({ marathiName: event.target.value })}
          />
        </div>
        <div>
          <label htmlFor="english-name" className="mb-1.5 block font-semibold">
            English name
          </label>
          <input
            id="english-name"
            className="field"
            value={draft.englishName}
            onChange={(event) => set({ englishName: event.target.value })}
          />
        </div>
        <Button className="w-full" onClick={fillWithAi} disabled={!name || busy}>
          <Sparkles className="h-4 w-4" /> {busy ? "Asking AI…" : "Fill the rest with AI"}
        </Button>
        {error && (
          <p role="alert" className="font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="category" className="mb-1.5 block font-semibold">
              Category
            </label>
            <select
              id="category"
              className="field"
              value={draft.category}
              onChange={(event) => set({ category: event.target.value })}
            >
              {[...new Set([...CATEGORIES, draft.category])].map((category) => (
                <option key={category}>{category}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="usual-quantity" className="mb-1.5 block font-semibold">
              Usual quantity
            </label>
            <input
              id="usual-quantity"
              className="field"
              placeholder="500 gm"
              value={draft.typicalQuantity ?? ""}
              onChange={(event) => set({ typicalQuantity: event.target.value })}
            />
          </div>
        </div>
        <div className="flex gap-3 pt-2">
          {onDelete && (
            <Button variant="danger" onClick={onDelete}>
              <Trash2 className="h-4 w-4" /> Delete
            </Button>
          )}
          <Button type="submit" variant="primary" className="flex-1" disabled={!name || busy}>
            Save
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
