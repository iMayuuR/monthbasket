"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { MonthlyItem, TotalOf } from "@/types";
import { categoryMarathi, sortCategories } from "@/lib/categories";
import { cn, formatRupees, groupBy } from "@/lib/utils";

interface MonthlyListProps {
  items: MonthlyItem[];
  totalOf: TotalOf;
  onToggle: (item: MonthlyItem) => void;
  onOpen: (item: MonthlyItem) => void;
}

const categoryOf = (item: MonthlyItem) => item.category || "Other";

export default function MonthlyList({ items, totalOf, onToggle, onOpen }: MonthlyListProps) {
  const [showBought, setShowBought] = useState(true);
  const pending = items.filter((item) => !item.checked);
  const bought = items.filter((item) => item.checked);
  const groups = groupBy(pending, categoryOf);

  return (
    <div>
      <div data-testid="section-to-buy">
        {pending.length === 0 && (
          <p className="rounded-2xl bg-accent-soft px-5 py-4 text-lg font-semibold text-accent">
            Everything on this list is bought.
          </p>
        )}
        {sortCategories(Object.keys(groups)).map((category) => (
          <section key={category} className="mb-6">
            <h3 className="mb-1 flex items-baseline gap-2 font-bold">
              {categoryMarathi(category)} <span className="font-normal text-muted">{category}</span>
            </h3>
            <Rows items={groups[category]} totalOf={totalOf} onToggle={onToggle} onOpen={onOpen} />
          </section>
        ))}
      </div>

      {bought.length > 0 && (
        <section data-testid="section-completed" className="mt-8">
          <button
            type="button"
            aria-expanded={showBought}
            onClick={() => setShowBought(!showBought)}
            className="flex min-h-11 w-full items-center gap-2 text-left font-bold"
          >
            Bought <span className="font-normal text-muted">{bought.length}</span>
            <ChevronDown className={cn("ml-auto h-5 w-5 text-muted transition", showBought && "rotate-180")} />
          </button>
          {showBought && <Rows items={bought} totalOf={totalOf} onToggle={onToggle} onOpen={onOpen} />}
        </section>
      )}
    </div>
  );
}

function Rows({ items, totalOf, onToggle, onOpen }: MonthlyListProps) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((item) => {
        const total = totalOf(item);
        return (
          <li key={item.id} data-testid="monthly-item" className="flex items-stretch">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.checked}
              aria-label={`${item.marathiName} bought`}
              onClick={() => onToggle(item)}
              className="flex w-12 shrink-0 items-center"
            >
              <span
                className={cn(
                  "flex h-7 w-7 items-center justify-center rounded-lg border-2 transition",
                  item.checked ? "border-accent bg-accent text-accent-ink" : "border-muted"
                )}
              >
                {item.checked && <Check className="h-5 w-5" strokeWidth={3} />}
              </span>
            </button>
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
            >
              <span className="min-w-0 flex-1">
                <span
                  className={cn(
                    "block text-lg font-semibold leading-snug",
                    item.checked && "text-muted line-through decoration-1"
                  )}
                >
                  {item.marathiName}
                </span>
                {item.name !== item.marathiName && (
                  <span className="block leading-snug text-muted">{item.name}</span>
                )}
              </span>
              <span className="shrink-0 text-right">
                <span
                  data-testid="item-quantity"
                  className={cn("block font-semibold leading-snug", item.checked && "text-muted")}
                >
                  {item.quantity || "Set quantity"}
                </span>
                {total !== undefined && (
                  <span data-testid="item-price" className="block leading-snug text-muted">
                    {formatRupees(total)}
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
