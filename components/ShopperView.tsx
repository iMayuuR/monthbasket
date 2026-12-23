"use client";

import { ReactNode } from "react";
import { Check, ChevronDown, ListChecks, MoreHorizontal, Pencil, ReceiptText, ScanLine, ShoppingCart } from "lucide-react";
import { MonthlyItem, TotalOf } from "@/types";
import { categoryMarathi, sortCategories } from "@/lib/categories";
import { monthLabel } from "@/lib/months";
import { cn, formatRupees, groupBy } from "@/lib/utils";
import { Button } from "./ui/Button";

export type ShopperTab = "buy" | "cart" | "bills";

interface ShopperViewProps {
  tab: ShopperTab;
  onTab: (tab: ShopperTab) => void;
  months: string[]; // newest first
  month: string;
  /** The latest earlier month that has a list. */
  previous?: string;
  onMonth: (month: string) => void;
  onMonthOptions: () => void;
  items: MonthlyItem[];
  totalOf: TotalOf;
  /** True for items found on a saved bill. */
  isPaid: (item: MonthlyItem) => boolean;
  cartTotal: number;
  onToggle: (item: MonthlyItem) => void;
  onOpen: (item: MonthlyItem) => void;
  onScanBill: () => void;
  /** Costs and bills of the month. */
  summary: ReactNode;
}

/** The screen used in the shop: what is left, what is in the cart, and the bill. */
export default function ShopperView({
  tab, onTab, months, month, previous, onMonth, onMonthOptions, items, totalOf, isPaid, cartTotal,
  onToggle, onOpen, onScanBill, summary,
}: ShopperViewProps) {
  const toBuy = items.filter((item) => !item.checked);
  // A ticked item is in the cart until a bill shows it was paid for.
  const inCart = items.filter((item) => item.checked && !isPaid(item));
  const paid = items.filter((item) => item.checked && isPaid(item));
  const rows = { totalOf, onToggle, onOpen };

  const tabs = [
    { id: "buy" as const, label: "To buy", icon: ListChecks, count: toBuy.length },
    { id: "cart" as const, label: "Cart", icon: ShoppingCart, count: inCart.length },
    { id: "bills" as const, label: "Bills", icon: ReceiptText, count: 0 },
  ];

  return (
    <main className="mx-auto max-w-2xl px-4 pt-4 sm:px-6">
      <div className="flex items-center justify-between gap-3">
        <div className="relative">
          <select
            aria-label="Month"
            value={month}
            onChange={(event) => onMonth(event.target.value)}
            className="h-11 cursor-pointer appearance-none rounded-xl bg-surface pl-4 pr-10 font-semibold"
          >
            {months.map((key) => (
              <option key={key} value={key}>
                {monthLabel(key)}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-3 h-5 w-5 text-muted" />
        </div>
        <Button size="icon" aria-label="Month options" onClick={onMonthOptions}>
          <MoreHorizontal className="h-5 w-5" />
        </Button>
      </div>

      <nav
        aria-label="Shopping"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] lg:static lg:mt-5 lg:rounded-2xl lg:border lg:pb-0"
      >
        <div className="mx-auto flex max-w-2xl">
          {tabs.map(({ id, label, icon: Icon, count }) => (
            <button
              key={id}
              type="button"
              data-testid={`tab-${id}`}
              aria-current={tab === id ? "page" : undefined}
              onClick={() => {
                onTab(id);
                window.scrollTo(0, 0);
              }}
              className={cn(
                "flex h-[4.5rem] flex-1 flex-col items-center justify-center gap-1 font-semibold leading-none",
                tab === id ? "text-accent" : "text-muted hover:text-ink"
              )}
            >
              <span className={cn("relative rounded-full px-5 py-1", tab === id && "bg-accent-soft")}>
                <Icon className="h-6 w-6" />
                {count > 0 && (
                  <span className="absolute -top-1 left-[calc(50%+0.4rem)] flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1 text-xs font-bold text-accent-ink">
                    {count}
                  </span>
                )}
              </span>
              {label}
            </button>
          ))}
        </div>
      </nav>

      {tab === "buy" &&
        (items.length === 0 ? (
          <Message testId="shopper-empty" title="यादी अजून आलेली नाही">
            <p>
              There is no list for {monthLabel(month)} yet. Items show up here by themselves when the List Maker adds
              them.
            </p>
            {previous && (
              <Button className="mt-5 bg-raised text-ink" onClick={() => onMonth(previous)}>
                Open {monthLabel(previous)}
              </Button>
            )}
          </Message>
        ) : (
          <>
            <Heading title="घ्यायचं आहे" note={`${items.length - toBuy.length} of ${items.length} picked`}>
              {toBuy.length} left
            </Heading>
            <div className="mb-6 h-2 overflow-hidden rounded-full bg-raised">
              <div
                className="h-full rounded-full bg-accent transition-[width] duration-300"
                style={{ width: `${((items.length - toBuy.length) / items.length) * 100}%` }}
              />
            </div>
            {toBuy.length === 0 && (
              <Message title="सगळं घेतलं!">
                <p>Everything on the list is picked.</p>
                <Button variant="primary" className="mt-5" onClick={() => onTab(inCart.length ? "cart" : "bills")}>
                  {inCart.length ? "Go to the cart" : "See the bills"}
                </Button>
              </Message>
            )}
            <ByCategory items={toBuy} {...rows} />
          </>
        ))}

      {tab === "cart" && (
        <>
          <section className="mt-5 flex items-center gap-4 rounded-2xl bg-surface p-5">
            <p className="min-w-0 flex-1">
              <span className="block text-muted">In cart, approx</span>
              <span data-testid="cart-total" className="block text-4xl font-extrabold leading-tight">
                {formatRupees(cartTotal)}
              </span>
            </p>
            <Button variant="primary" size="lg" onClick={onScanBill}>
              <ScanLine className="h-6 w-6" /> Scan bill
            </Button>
          </section>
          {inCart.length === 0 && (
            <Message title="कार्ट रिकामी आहे">
              <p>Tap an item under To buy when you put it in the cart.</p>
            </Message>
          )}
          {inCart.length > 0 && (
            <section data-testid="section-cart" className="mt-6">
              <h2 className="mb-2 font-bold">
                In cart <span className="font-normal text-muted">tap to put an item back</span>
              </h2>
              <Cards items={inCart} {...rows} />
            </section>
          )}
          {paid.length > 0 && (
            <section data-testid="section-completed" className="mt-8">
              <h2 className="mb-2 font-bold">
                Bought <span className="font-normal text-muted">on a saved bill</span>
              </h2>
              <Cards items={paid} {...rows} />
            </section>
          )}
        </>
      )}

      {tab === "bills" && <div className="mt-5">{summary}</div>}
    </main>
  );
}

function Heading({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <div className="mb-3 mt-6 flex items-end justify-between gap-4">
      <h2 className="leading-tight">
        <span className="block text-lg text-muted">{title}</span>
        <span className="block text-4xl font-extrabold leading-tight">{children}</span>
      </h2>
      <p data-testid="progress" className="pb-1 text-muted">
        {note}
      </p>
    </div>
  );
}

function Message({ title, testId, children }: { title: string; testId?: string; children: ReactNode }) {
  return (
    <div data-testid={testId} className="mt-6 rounded-2xl bg-surface px-6 py-8 text-lg text-muted">
      <p className="text-2xl font-bold text-ink">{title}</p>
      {children}
    </div>
  );
}

interface CardsProps {
  items: MonthlyItem[];
  totalOf: TotalOf;
  onToggle: (item: MonthlyItem) => void;
  onOpen: (item: MonthlyItem) => void;
}

function ByCategory({ items, ...rows }: CardsProps) {
  const groups = groupBy(items, (item) => item.category || "Other");
  return (
    <>
      {sortCategories(Object.keys(groups)).map((category) => (
        <section key={category} className="mb-6">
          <h3 className="mb-2 font-bold">
            {categoryMarathi(category)} <span className="font-normal text-muted">{category}</span>
          </h3>
          <Cards items={groups[category]} {...rows} />
        </section>
      ))}
    </>
  );
}

/** Large targets, for one thumb in a shop. A tap moves the item in or out of the cart. */
function Cards({ items, totalOf, onToggle, onOpen }: CardsProps) {
  return (
    <ul className="space-y-2">
      {items.map((item) => {
        const total = totalOf(item);
        return (
          <li key={item.id} data-testid="shopper-item" className="flex items-stretch rounded-2xl bg-surface">
            <button
              type="button"
              role="checkbox"
              aria-checked={item.checked}
              aria-label={`${item.marathiName} in cart`}
              onClick={() => onToggle(item)}
              className="flex min-h-[4.75rem] min-w-0 flex-1 items-center gap-4 rounded-2xl py-3 pl-4 text-left"
            >
              <span
                className={cn(
                  "flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2",
                  item.checked ? "border-accent bg-accent text-accent-ink" : "border-muted"
                )}
              >
                {item.checked && <Check className="h-5 w-5" strokeWidth={3} />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xl font-bold leading-snug">{item.marathiName}</span>
                {item.name !== item.marathiName && <span className="block leading-snug text-muted">{item.name}</span>}
              </span>
              <span className="shrink-0 text-right">
                {item.quantity && <span className="block text-xl font-bold leading-snug">{item.quantity}</span>}
                {total !== undefined && (
                  <span data-testid="item-price" className="block leading-snug text-muted">
                    {formatRupees(total)}
                  </span>
                )}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Edit ${item.marathiName}`}
              onClick={() => onOpen(item)}
              className="flex w-12 shrink-0 items-center justify-center text-muted hover:text-ink"
            >
              <Pencil className="h-5 w-5" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
