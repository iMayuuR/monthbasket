"use client";

import { ReactNode, useState } from "react";
import { Check, ChevronDown, Pencil } from "lucide-react";
import { MonthlyItem, TotalOf } from "@/types";
import { Role } from "@/hooks/useRole";
import { categoryMarathi, sortCategories } from "@/lib/categories";
import { cn, formatRupees, groupBy } from "@/lib/utils";

interface RowsProps {
  role: Role;
  items: MonthlyItem[];
  totalOf: TotalOf;
  onToggle: (item: MonthlyItem) => void;
  onOpen: (item: MonthlyItem) => void;
}

interface MonthlyListProps extends RowsProps {
  /** True for items found on a saved bill. */
  isPaid: (item: MonthlyItem) => boolean;
}

const categoryOf = (item: MonthlyItem) => item.category || "Other";

export default function MonthlyList({ items, isPaid, ...rowProps }: MonthlyListProps) {
  const shopping = rowProps.role === "shopper";
  const pending = items.filter((item) => !item.checked);
  const ticked = items.filter((item) => item.checked);
  // For the Shopper, a ticked item is in the cart until a bill shows it was paid for.
  const inCart = shopping ? ticked.filter((item) => !isPaid(item)) : [];
  const bought = shopping ? ticked.filter(isPaid) : ticked;
  const groups = groupBy(pending, categoryOf);

  return (
    <div>
      <div data-testid="section-to-buy">
        {pending.length === 0 && (
          <p className="rounded-2xl bg-accent-soft px-5 py-4 text-lg font-semibold text-accent">
            Everything on this list is {shopping ? "picked" : "bought"}.
          </p>
        )}
        {sortCategories(Object.keys(groups)).map((category) => (
          <section key={category} className="mb-6">
            <h3 className="mb-1 flex items-baseline gap-2 font-bold">
              {categoryMarathi(category)} <span className="font-normal text-muted">{category}</span>
            </h3>
            <Rows items={groups[category]} {...rowProps} />
          </section>
        ))}
      </div>

      {inCart.length > 0 && (
        <Section title="In cart" count={inCart.length} testId="section-cart">
          <Rows items={inCart} {...rowProps} />
        </Section>
      )}
      {bought.length > 0 && (
        <Section title="Bought" count={bought.length} testId="section-completed">
          <Rows items={bought} {...rowProps} />
        </Section>
      )}
    </div>
  );
}

function Section({ title, count, testId, children }: { title: string; count: number; testId: string; children: ReactNode }) {
  const [open, setOpen] = useState(true);
  return (
    <section data-testid={testId} className="mt-8">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-11 w-full items-center gap-2 text-left font-bold"
      >
        {title} <span className="font-normal text-muted">{count}</span>
        <ChevronDown className={cn("ml-auto h-5 w-5 text-muted transition", open && "rotate-180")} />
      </button>
      {open && children}
    </section>
  );
}

/** The Shopper taps a row to tick it. The List Maker taps a row to edit it, and only sees what is ticked. */
function Rows({ role, items, totalOf, onToggle, onOpen }: RowsProps) {
  return (
    <ul className="divide-y divide-line border-y border-line">
      {items.map((item) => (
        <li key={item.id} data-testid="monthly-item" className="flex items-stretch">
          {role === "shopper" ? (
            <>
              <button
                type="button"
                role="checkbox"
                aria-checked={item.checked}
                aria-label={`${item.marathiName} in cart`}
                onClick={() => onToggle(item)}
                className="flex min-h-16 min-w-0 flex-1 items-center gap-4 py-2.5 text-left"
              >
                <span
                  className={cn(
                    "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 transition",
                    item.checked ? "border-accent bg-accent text-accent-ink" : "border-muted"
                  )}
                >
                  {item.checked && <Check className="h-5 w-5" strokeWidth={3} />}
                </span>
                <ItemText item={item} total={totalOf(item)} />
              </button>
              <button
                type="button"
                aria-label={`Edit ${item.marathiName}`}
                onClick={() => onOpen(item)}
                className="-mr-3 flex w-12 shrink-0 items-center justify-center text-muted hover:text-ink"
              >
                <Pencil className="h-5 w-5" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => onOpen(item)}
              className="flex min-w-0 flex-1 items-center gap-3 py-2.5 text-left"
            >
              {item.checked && <Check aria-label="Bought" className="h-5 w-5 shrink-0 text-accent" strokeWidth={3} />}
              <ItemText item={item} total={totalOf(item)} />
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

function ItemText({ item, total }: { item: MonthlyItem; total: number | undefined }) {
  return (
    <>
      <span className="min-w-0 flex-1">
        <span
          className={cn(
            "block text-lg font-semibold leading-snug",
            item.checked && "text-muted line-through decoration-1"
          )}
        >
          {item.marathiName}
        </span>
        {item.name !== item.marathiName && <span className="block leading-snug text-muted">{item.name}</span>}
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
    </>
  );
}
