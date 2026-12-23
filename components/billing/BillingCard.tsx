"use client";

import { ReceiptText, ScanLine } from "lucide-react";
import { MonthSummary, formatRupees } from "@/lib/pricing/bills";
import { primaryButton, secondaryButton } from "./Sheet";

interface BillingCardProps {
  summary: MonthSummary;
  budget?: number;
  onAddBill: () => void;
  onOpenHistory: () => void;
}

export default function BillingCard({ summary, budget, onAddBill, onOpenHistory }: BillingCardProps) {
  const { estimated, actual, remaining, matched } = summary;
  const spent = actual ?? 0;
  // Before the first bill the estimate is the forecast; after it, real money plus what is left.
  const forecast = actual === null ? estimated : spent + remaining;
  const difference = matched.paid - matched.estimated;

  return (
    <section
      data-testid="billing-card"
      aria-label="Billing"
      className="mb-4 sm:mb-6 p-4 sm:p-5 rounded-2xl bg-white dark:bg-neutral-950 border border-gray-200 dark:border-neutral-800 text-gray-900 dark:text-gray-100"
    >
      <div className="grid grid-cols-2 gap-4">
        <div>
          <p className="text-sm text-gray-600 dark:text-gray-400">Estimated</p>
          <p data-testid="billing-estimated" className="text-2xl sm:text-3xl font-bold">
            {formatRupees(estimated)}
          </p>
        </div>
        <div>
          <p className="text-sm text-gray-600 dark:text-gray-400">Paid on bills</p>
          <p data-testid="billing-actual" className="text-2xl sm:text-3xl font-bold">
            {actual === null ? <span className="text-gray-400 dark:text-neutral-500">No bill yet</span> : formatRupees(actual)}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-1 text-sm text-gray-700 dark:text-gray-300">
        {matched.count > 0 && Math.round(difference) !== 0 && (
          <p data-testid="billing-difference">
            {formatRupees(Math.abs(difference))} {difference > 0 ? "more" : "less"} than estimated for the{" "}
            {matched.count} billed {matched.count === 1 ? "item" : "items"}
          </p>
        )}
        {actual !== null && remaining > 0 && <p>About {formatRupees(remaining)} still to buy</p>}
        {!!budget && forecast > 0 && (
          <p
            data-testid="billing-budget"
            className={forecast > budget ? "font-semibold text-red-700 dark:text-red-400" : undefined}
          >
            {forecast > budget
              ? `Likely to go ${formatRupees(forecast - budget)} over your ${formatRupees(budget)} budget`
              : `${formatRupees(budget - forecast)} likely left from your ${formatRupees(budget)} budget`}
          </p>
        )}
      </div>

      <div className="mt-4 flex gap-2">
        <button onClick={onAddBill} className={`${primaryButton} flex-1 sm:flex-none`}>
          <ScanLine className="w-4 h-4" /> Add bill
        </button>
        <button onClick={onOpenHistory} className={`${secondaryButton} flex-1 sm:flex-none`}>
          <ReceiptText className="w-4 h-4" /> Bills and trends
        </button>
      </div>
    </section>
  );
}
