"use client";

import { useEffect, useState } from "react";
import { ImageIcon, Trash2 } from "lucide-react";
import { Bill, MonthSummary, formatRupees } from "@/lib/pricing/bills";
import { getBillImages } from "@/lib/bill-images";
import Sheet from "./Sheet";

interface BillHistorySheetProps {
  isOpen: boolean;
  /** Newest month first. */
  months: MonthSummary[];
  bills: Bill[];
  onClose: () => void;
  onDeleteBill: (id: string) => void;
}

const MONTHS_SHOWN = 6;

const monthName = (key: string) => {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1).toLocaleDateString("en-IN", { month: "short", year: "numeric" });
};

const dayName = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function BillHistorySheet({ isOpen, months, bills, onClose, onDeleteBill }: BillHistorySheetProps) {
  const newestFirst = [...bills].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <Sheet isOpen={isOpen} title="Bills and trends" onClose={onClose}>
      <MonthlySpending months={months.slice(0, MONTHS_SHOWN)} />
      <h3 className="mt-8 mb-1 font-bold">Bills</h3>
      {newestFirst.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-400">
          No bills yet. Add one after shopping, and the next estimate will use the prices you paid.
        </p>
      ) : (
        <ul className="divide-y divide-gray-200 dark:divide-neutral-800">
          {newestFirst.map((bill) => (
            <BillRow key={bill.id} bill={bill} onDelete={() => onDeleteBill(bill.id)} />
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function MonthlySpending({ months }: { months: MonthSummary[] }) {
  const max = Math.max(...months.flatMap((month) => [month.estimated, month.actual ?? 0]), 1);
  return (
    <figure data-testid="spending-trend">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-3">
        <h3 className="font-bold">Monthly spending</h3>
        <span className="flex gap-4 text-xs text-gray-600 dark:text-gray-400">
          <Key className="bg-[#7c3aed] dark:bg-[#8b5cf6]">Estimated</Key>
          <Key className="bg-[#0d9488]">Paid</Key>
        </span>
      </figcaption>
      {months.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-400">Months with a list or a bill will show here.</p>
      ) : (
        <ul className="space-y-4">
          {months.map((month) => (
            <li key={month.monthKey} className="grid grid-cols-[4.5rem_1fr] items-center gap-3 text-sm">
              <span className="text-gray-700 dark:text-gray-300">{monthName(month.monthKey)}</span>
              <div className="space-y-0.5">
                <Bar value={month.estimated} max={max} label="Estimated" className="bg-[#7c3aed] dark:bg-[#8b5cf6]" />
                <Bar value={month.actual} max={max} label="Paid" className="bg-[#0d9488]" />
              </div>
            </li>
          ))}
        </ul>
      )}
    </figure>
  );
}

function Key({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2.5 h-2.5 rounded-sm ${className}`} />
      {children}
    </span>
  );
}

function Bar({ value, max, label, className }: { value: number | null; max: number; label: string; className: string }) {
  return (
    <div className="flex items-center gap-2 h-4">
      {!!value && (
        // The fifth kept free is where the longest bar's own label goes.
        <div className={`h-3 rounded-r ${className}`} style={{ width: `${(value / max) * 78}%`, minWidth: 2 }} />
      )}
      <span className="text-xs text-gray-700 dark:text-gray-300 whitespace-nowrap">
        <span className="sr-only">{label} </span>
        {value === null ? "No bill" : formatRupees(value)}
      </span>
    </div>
  );
}

function BillRow({ bill, onDelete }: { bill: Bill; onDelete: () => void }) {
  const [confirming, setConfirming] = useState(false);
  const [photos, setPhotos] = useState<{ url: string; isPdf: boolean }[] | null>(null);

  useEffect(() => () => photos?.forEach((photo) => URL.revokeObjectURL(photo.url)), [photos]);

  const showPhotos = async () => {
    try {
      const files = await getBillImages(bill.id);
      setPhotos(files.map((file) => ({ url: URL.createObjectURL(file), isPdf: file.type === "application/pdf" })));
    } catch (error) {
      console.error("Could not open the bill photo:", error);
      setPhotos([]);
    }
  };

  return (
    <li data-testid="bill-row">
      <details className="py-1">
        <summary className="flex items-center justify-between gap-3 min-h-12 cursor-pointer">
          <span className="min-w-0">
            <span className="block font-medium truncate">{bill.store}</span>
            <span className="block text-xs text-gray-600 dark:text-gray-400">
              {dayName(bill.date)}, for the {monthName(bill.monthKey)} list
            </span>
          </span>
          <span className="font-bold">{formatRupees(bill.total)}</span>
        </summary>
        <ul className="py-2 space-y-1.5 text-sm">
          {bill.lines.map((line) => (
            <li key={line.id} className="flex justify-between gap-3">
              <span className="min-w-0">
                {line.name} <span className="text-gray-600 dark:text-gray-400">{line.quantity}</span>
              </span>
              <span className="shrink-0">{formatRupees(line.amount)}</span>
            </li>
          ))}
        </ul>
        {photos?.map((photo) =>
          photo.isPdf ? (
            <a key={photo.url} href={photo.url} target="_blank" rel="noreferrer" className="block py-2 text-sm font-semibold underline">
              Open PDF
            </a>
          ) : (
            <img key={photo.url} src={photo.url} alt={`Bill from ${bill.store}`} className="my-2 w-full rounded-lg" />
          )
        )}
        {photos?.length === 0 && (
          <p className="py-2 text-sm text-gray-600 dark:text-gray-400">
            No photo on this phone. Photos stay on the phone that took them.
          </p>
        )}
        <div className="flex gap-2 pb-2">
          {!photos && (
            <button onClick={showPhotos} className="min-h-11 px-3 inline-flex items-center gap-2 rounded-lg text-sm font-medium hover:bg-gray-100 dark:hover:bg-neutral-800">
              <ImageIcon className="w-4 h-4" /> Show photo
            </button>
          )}
          <button
            onClick={() => (confirming ? onDelete() : setConfirming(true))}
            onBlur={() => setConfirming(false)}
            className="min-h-11 px-3 inline-flex items-center gap-2 rounded-lg text-sm font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40"
          >
            <Trash2 className="w-4 h-4" /> {confirming ? "Tap again to delete" : "Delete bill"}
          </button>
        </div>
      </details>
    </li>
  );
}
