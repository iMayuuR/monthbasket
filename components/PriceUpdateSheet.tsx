"use client";

import { useEffect, useState } from "react";
import { GroceryItem } from "@/types";
import { PriceContext } from "@/lib/pricing/bills";
import { PriceCheck, PriceChange, checkPrices, itemsToCheck } from "@/services/price-check";
import { formatRupees } from "@/lib/utils";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface PriceUpdateSheetProps {
  catalog: GroceryItem[];
  prices: PriceContext;
  onClose: () => void;
  /** New prices by marketKey(), and how many there are. */
  onApply: (found: Record<string, number>, count: number) => void;
}

const rupees = (rate: number) => (rate < 20 ? `₹${Number(rate.toFixed(1))}` : formatRupees(rate));

/** Looks up today's prices with AI and shows them. Only ticked rows are saved. */
export default function PriceUpdateSheet({ catalog, prices, onClose, onApply }: PriceUpdateSheetProps) {
  // Read once, so a sync in the background does not start the search again.
  const [items] = useState(() => itemsToCheck(catalog, prices));
  const [attempt, setAttempt] = useState(0);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<PriceCheck>();
  const [error, setError] = useState<string>();
  const [picked, setPicked] = useState<Set<string>>(new Set());

  useEffect(() => {
    const controller = new AbortController();
    setDone(0);
    setError(undefined);
    checkPrices(items, prices, (count) => !controller.signal.aborted && setDone(count), controller.signal)
      .then((found) => {
        if (controller.signal.aborted) return;
        setPicked(new Set(found.changes.filter((change) => !change.doubtful).map((change) => change.key)));
        setResult(found);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e instanceof Error ? e.message : "Could not look up prices.");
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);

  const changes = result?.changes ?? [];
  const chosen = changes.filter((change) => picked.has(change.key));

  const toggle = (key: string) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });

  return (
    <Sheet
      open
      full
      onClose={onClose}
      title="Update prices with AI"
      subtitle={changes.length > 0 ? "Untick anything that looks wrong." : undefined}
      testId="price-update"
      footer={
        changes.length > 0 && (
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            disabled={chosen.length === 0}
            onClick={() => onApply(Object.fromEntries(chosen.map(({ key, value }) => [key, value])), chosen.length)}
          >
            Save {chosen.length} {chosen.length === 1 ? "price" : "prices"}
          </Button>
        )
      }
    >
      {error ? (
        <div role="alert" className="py-6">
          <p className="text-lg font-semibold">{error}</p>
          <p className="mt-1 text-muted">No price was changed.</p>
          <Button variant="primary" className="mt-5" onClick={() => setAttempt(attempt + 1)}>
            Try again
          </Button>
        </div>
      ) : !result ? (
        <div role="status" className="py-6">
          <p className="text-lg font-semibold">Looking up today&apos;s prices online</p>
          <p className="mt-1 text-muted">
            {done} of {items.length} items checked. This can take a minute or two, so keep the app open.
          </p>
          <div className="mt-5 h-2 overflow-hidden rounded-full bg-raised">
            <div
              className="h-full rounded-full bg-accent transition-[width] duration-300"
              style={{ width: `${(done / Math.max(1, items.length)) * 100}%` }}
            />
          </div>
        </div>
      ) : (
        <>
          <p className="mb-2 text-muted">
            {changes.length === 0 && "AI found no price that changed. "}
            {result.missing > 0 &&
              `No price was found for ${result.missing} of ${items.length} items, so those stay the same. `}
            Prices you typed and prices from your bills stay as they are.
          </p>
          <ul className="divide-y divide-line">
            {changes.map((change) => (
              <PriceRow
                key={change.key}
                change={change}
                checked={picked.has(change.key)}
                onToggle={() => toggle(change.key)}
              />
            ))}
          </ul>
        </>
      )}
    </Sheet>
  );
}

function PriceRow({ change, checked, onToggle }: { change: PriceChange; checked: boolean; onToggle: () => void }) {
  const { item, before, after, unit, site, doubtful } = change;
  const percent = Math.round((after / before - 1) * 100);
  return (
    <li>
      <label className="flex cursor-pointer gap-3 py-3">
        <input
          type="checkbox"
          className="mt-1 h-6 w-6 shrink-0 accent-[rgb(var(--accent))]"
          checked={checked}
          onChange={onToggle}
        />
        <span className="min-w-0 flex-1">
          <span className="block text-lg font-semibold leading-snug">
            {item.marathiName} <span className="font-normal text-muted">{item.englishName}</span>
          </span>
          {site && <span className="block break-words text-muted">{site}</span>}
          {doubtful && <span className="block text-danger">This may be another product or size, so check it first.</span>}
        </span>
        <span className="shrink-0 text-right leading-snug">
          <span className="block text-lg font-semibold">
            <s className="font-normal text-muted">{rupees(before)}</s> {rupees(after)}
          </span>
          <span className="block text-muted">
            per {unit}, {percent > 0 ? "+" : ""}
            {percent}%
          </span>
        </span>
      </label>
    </li>
  );
}
