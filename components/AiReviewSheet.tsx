"use client";

import { useState } from "react";
import { GroceryItem } from "@/types";
import { AiChange } from "@/services/ai";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface AiReviewSheetProps {
  title: string;
  changes: AiChange[];
  onApply: (items: GroceryItem[]) => void;
  onClose: () => void;
}

const FIELDS = ["marathiName", "englishName", "category", "typicalQuantity"] as const;

/** Shows what AI proposes. Only ticked rows are saved. */
export default function AiReviewSheet({ title, changes, onApply, onClose }: AiReviewSheetProps) {
  const [picked, setPicked] = useState(() => new Set(changes.map((change) => change.item.id)));

  const toggle = (id: number) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(id)) next.add(id);
      return next;
    });

  return (
    <Sheet
      open
      full
      onClose={onClose}
      title={title}
      subtitle="Untick anything you don't want."
      testId="ai-review"
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={picked.size === 0}
          onClick={() => onApply(changes.filter((c) => picked.has(c.item.id)).map((c) => c.item))}
        >
          Save {picked.size} {picked.size === 1 ? "item" : "items"}
        </Button>
      }
    >
      <ul className="divide-y divide-line">
        {changes.map(({ item, before, reason }) => (
          <li key={item.id}>
            <label className="flex cursor-pointer gap-3 py-3">
              <input
                type="checkbox"
                className="mt-1 h-6 w-6 shrink-0 accent-[rgb(var(--accent))]"
                checked={picked.has(item.id)}
                onChange={() => toggle(item.id)}
              />
              <span className="min-w-0">
                <span className="block text-lg font-semibold leading-snug">
                  {item.marathiName} <span className="font-normal text-muted">{item.englishName}</span>
                </span>
                {before ? (
                  FIELDS.filter((field) => (before[field] ?? "") !== (item[field] ?? "")).map((field) => (
                    <span key={field} className="block">
                      <s className="text-muted">{before[field] || "empty"}</s> → {item[field] || "empty"}
                    </span>
                  ))
                ) : (
                  <span className="block">
                    {item.category}, {item.typicalQuantity}
                  </span>
                )}
                {reason && <span className="block text-muted">{reason}</span>}
              </span>
            </label>
          </li>
        ))}
      </ul>
    </Sheet>
  );
}
