"use client";

import { MonthData, TotalOf } from "@/types";
import { formatRupees } from "@/lib/utils";

interface MonthSummaryProps {
  data: MonthData;
  totalOf: TotalOf;
  onBudget: (budget: number | undefined) => void;
}

export default function MonthSummary({ data, totalOf, onBudget }: MonthSummaryProps) {
  const sum = (checked: boolean) =>
    data.items.filter((item) => item.checked === checked).reduce((total, item) => total + (totalOf(item) ?? 0), 0);
  const [toBuy, bought] = [sum(false), sum(true)];
  const unpriced = data.items.filter((item) => totalOf(item) === undefined).length;
  const left = data.totalBudget ? data.totalBudget - toBuy - bought : undefined;

  return (
    <section aria-label="Cost" data-testid="month-summary" className="rounded-2xl bg-surface p-5">
      <p className="text-muted">Estimated total</p>
      <p data-testid="month-total" className="text-4xl font-extrabold leading-tight">
        {formatRupees(toBuy + bought)}
      </p>
      {unpriced > 0 && (
        <p className="text-muted">
          {unpriced} {unpriced === 1 ? "item has" : "items have"} no price yet
        </p>
      )}
      <dl className="mt-4 grid grid-cols-2 gap-y-1">
        <dt className="text-muted">To buy</dt>
        <dd className="text-right font-semibold">{formatRupees(toBuy)}</dd>
        <dt className="text-muted">Bought</dt>
        <dd className="text-right font-semibold">{formatRupees(bought)}</dd>
      </dl>
      <label htmlFor="budget" className="mb-1.5 mt-4 block font-semibold">
        Budget for the month
      </label>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">₹</span>
        <input
          id="budget"
          type="number"
          inputMode="numeric"
          min="0"
          className="field pl-8"
          value={data.totalBudget ?? ""}
          onChange={(event) => {
            const value = parseFloat(event.target.value);
            onBudget(value > 0 ? value : undefined);
          }}
        />
      </div>
      {left !== undefined && (
        <p
          data-testid="budget-left"
          className={`mt-2 font-semibold ${left < 0 ? "text-danger" : "text-accent"}`}
        >
          {formatRupees(Math.abs(left))} {left < 0 ? "over budget" : "left"}
        </p>
      )}
    </section>
  );
}
