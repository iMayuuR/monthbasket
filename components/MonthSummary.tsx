"use client";

import { ReceiptText, ScanLine } from "lucide-react";
import { Role } from "@/hooks/useRole";
import { MonthCosts } from "@/lib/pricing/bills";
import { formatRupees } from "@/lib/utils";
import { Button } from "./ui/Button";

interface MonthSummaryProps {
  role: Role;
  costs: MonthCosts;
  budget: number | undefined;
  onBudget: (budget: number | undefined) => void;
  onAddBill: () => void;
  onOpenBills: () => void;
}

export default function MonthSummary({ role, costs, budget, onBudget, onAddBill, onOpenBills }: MonthSummaryProps) {
  const { estimated, paid, toBuy, boughtWithoutBill, matched, extras } = costs;
  const left = budget ? budget - (paid ?? 0) - toBuy - boughtWithoutBill : undefined;
  const difference = Math.round(matched.paid - matched.estimated);

  return (
    <section aria-label="Cost" data-testid="month-summary" className="rounded-2xl bg-surface p-5">
      <p className="text-muted">Estimated total</p>
      <p data-testid="month-total" className="text-4xl font-extrabold leading-tight">
        {formatRupees(estimated)}
      </p>
      <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-1">
        {paid !== null && <Row label="Paid on bills" value={paid} testId="paid" />}
        <Row label="To buy" value={toBuy} />
        {(paid === null || boughtWithoutBill > 0) && (
          <Row
            label={role === "shopper" ? "In cart" : paid === null ? "Bought" : "Bought, not on a bill"}
            value={boughtWithoutBill}
          />
        )}
        {extras.count > 0 && <Row label="Not on the list (in bills)" value={extras.paid} />}
      </dl>
      {matched.count > 0 && (
        <p data-testid="bill-difference" className="mt-3">
          {difference === 0
            ? "The bill matched the estimate."
            : `${formatRupees(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than estimated for ${
                matched.count
              } billed ${matched.count === 1 ? "item" : "items"}.`}
        </p>
      )}

      {role === "shopper" ? (
        <div className="mt-4 flex gap-2">
          {/* Phones have this button in the bar at the bottom. */}
          <Button variant="primary" className="hidden flex-1 lg:inline-flex" onClick={onAddBill}>
            <ScanLine className="h-5 w-5" /> Scan bill
          </Button>
          <Button className="flex-1 bg-raised" onClick={onOpenBills}>
            <ReceiptText className="h-5 w-5" /> Bills
          </Button>
        </div>
      ) : (
        <>
          <label htmlFor="budget" className="mb-1.5 mt-5 block font-semibold">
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
              value={budget ?? ""}
              onChange={(event) => {
                const value = parseFloat(event.target.value);
                onBudget(value > 0 ? value : undefined);
              }}
            />
          </div>
        </>
      )}
      {left !== undefined && (
        <p
          data-testid="budget-left"
          className={`mt-3 font-semibold ${left < 0 ? "text-danger" : "text-accent"}`}
        >
          {formatRupees(Math.abs(left))} {left < 0 ? "over budget" : role === "shopper" ? "left in the budget" : "left"}
        </p>
      )}
    </section>
  );
}

function Row({ label, value, testId }: { label: string; value: number; testId?: string }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd data-testid={testId} className="text-right font-semibold">
        {formatRupees(value)}
      </dd>
    </>
  );
}
