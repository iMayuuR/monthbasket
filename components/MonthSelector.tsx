"use client";

import { useEffect, useRef } from "react";
import { Plus } from "lucide-react";
import { monthLabel, nextMonthKey } from "@/lib/months";
import { cn } from "@/lib/utils";

interface MonthSelectorProps {
  months: string[]; // newest first
  selected: string;
  onSelect: (month: string) => void;
  /** Leave out to hide the button for a new month. */
  onAdd?: (month: string) => void;
}

export default function MonthSelector({ months, selected, onSelect, onAdd }: MonthSelectorProps) {
  const current = useRef<HTMLButtonElement>(null);
  const next = nextMonthKey(months[0]);

  useEffect(() => {
    // The braces matter: newer browsers return a promise here, which React would take for a cleanup function.
    current.current?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [selected]);

  return (
    <nav aria-label="Months" data-testid="month-selector" className="border-b border-line">
      <div className="no-scrollbar mx-auto flex max-w-6xl gap-2 overflow-x-auto px-4 py-3 sm:px-6">
        {onAdd && (
          <button
            type="button"
            onClick={() => onAdd(next)}
            data-testid="new-month"
            className="flex h-10 shrink-0 items-center gap-1 rounded-full border border-dashed border-muted px-3.5 font-semibold text-muted hover:text-ink"
          >
            <Plus className="h-4 w-4" />
            {monthLabel(next, "short")}
          </button>
        )}
        {months.map((month) => (
          <button
            key={month}
            ref={month === selected ? current : undefined}
            type="button"
            aria-current={month === selected ? "page" : undefined}
            onClick={() => onSelect(month)}
            className={cn(
              "h-10 shrink-0 rounded-full px-4 font-semibold",
              month === selected ? "bg-ink text-bg" : "bg-surface text-muted hover:text-ink"
            )}
          >
            {monthLabel(month, "short")}
          </button>
        ))}
      </div>
    </nav>
  );
}
