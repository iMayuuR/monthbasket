"use client";

import { useEffect, useState } from "react";
import { ChevronDown, ImageIcon, Plus, Trash2 } from "lucide-react";
import { Bill, MonthCosts } from "@/lib/pricing/bills";
import { getBillPhotos } from "@/lib/bill-photos";
import { monthLabel } from "@/lib/months";
import { cn, formatRupees } from "@/lib/utils";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

export type MonthHistory = { month: string; costs: MonthCosts }[];

interface BillHistorySheetProps {
  /** Newest month first. */
  history: MonthHistory;
  bills: Bill[];
  onClose: () => void;
  onAdd: () => void;
  onDelete: (bill: Bill) => void;
}

const MONTHS_SHOWN = 6;
const ESTIMATED = "bg-[#7c5cd6] dark:bg-[#9085e9]";
const PAID = "bg-[#0e8a45] dark:bg-[#1fa35a]";

const dayLabel = (date: string) =>
  new Date(`${date}T00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });

export default function BillHistorySheet({ history, bills, onClose, onAdd, onDelete }: BillHistorySheetProps) {
  const newestFirst = [...bills].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));

  return (
    <Sheet open full onClose={onClose} title="Bills and spending" testId="bill-history">
      <MonthlySpending months={history.slice(0, MONTHS_SHOWN)} />

      <div className="mt-8 flex items-center justify-between">
        <h3 className="text-lg font-bold">Bills</h3>
        <Button size="sm" className="h-11" onClick={onAdd}>
          <Plus className="h-4 w-4" /> Add a bill
        </Button>
      </div>
      {newestFirst.length === 0 ? (
        <p className="mt-2 text-muted">
          No bills yet. Add one after shopping, and the next estimate will use the prices you paid.
        </p>
      ) : (
        <ul className="mt-2 divide-y divide-line border-y border-line">
          {newestFirst.map((bill) => (
            <BillRow key={bill.id} bill={bill} onDelete={() => onDelete(bill)} />
          ))}
        </ul>
      )}
    </Sheet>
  );
}

function MonthlySpending({ months }: { months: MonthHistory }) {
  if (months.length === 0) return null;
  const max = Math.max(...months.flatMap(({ costs }) => [costs.estimated, costs.paid ?? 0]), 1);
  return (
    <figure data-testid="spending-trend">
      <figcaption className="mb-3 flex flex-wrap items-baseline justify-between gap-x-4">
        <h3 className="text-lg font-bold">Month by month</h3>
        <span className="flex gap-4 text-muted">
          <Key color={ESTIMATED}>Estimated</Key>
          <Key color={PAID}>Paid</Key>
        </span>
      </figcaption>
      <ul className="space-y-4">
        {months.map(({ month, costs }) => (
          <li key={month} className="grid grid-cols-[5rem_1fr] items-center gap-3">
            <span>{monthLabel(month, "short")}</span>
            <span>
              <Bar label="Estimated" value={costs.estimated} max={max} color={ESTIMATED} />
              <Bar label="Paid" value={costs.paid} max={max} color={PAID} />
            </span>
          </li>
        ))}
      </ul>
    </figure>
  );
}

function Key({ color, children }: { color: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={cn("h-3 w-3 rounded-sm", color)} />
      {children}
    </span>
  );
}

function Bar({ label, value, max, color }: { label: string; value: number | null; max: number; color: string }) {
  return (
    <span className="flex h-6 items-center gap-2">
      {!!value && (
        // The width kept free holds the longest bar's own label.
        <span className={cn("h-3.5 rounded-r", color)} style={{ width: `${(value / max) * 72}%`, minWidth: 2 }} />
      )}
      <span className="whitespace-nowrap text-sm">
        <span className="sr-only">{label} </span>
        {value === null ? <span className="text-muted">No bill</span> : formatRupees(value)}
      </span>
    </span>
  );
}

function BillRow({ bill, onDelete }: { bill: Bill; onDelete: () => void }) {
  const [open, setOpen] = useState(false);
  const [photos, setPhotos] = useState<{ url: string; isPdf: boolean }[]>();

  useEffect(() => () => photos?.forEach((photo) => URL.revokeObjectURL(photo.url)), [photos]);

  const showPhotos = async () => {
    const files = await getBillPhotos(bill.id).catch((error) => {
      console.error("Could not open the bill photo:", error);
      return [];
    });
    setPhotos(files.map((file) => ({ url: URL.createObjectURL(file), isPdf: file.type === "application/pdf" })));
  };

  return (
    <li data-testid="bill-row">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="flex min-h-14 w-full items-center gap-3 py-2 text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-semibold leading-snug">{bill.store}</span>
          <span className="block text-muted">
            {dayLabel(bill.date)}, {monthLabel(bill.monthKey)} list
          </span>
        </span>
        <span className="text-lg font-bold">{formatRupees(bill.total)}</span>
        <ChevronDown className={cn("h-5 w-5 text-muted transition", open && "rotate-180")} />
      </button>
      {open && (
        <div className="pb-4">
          <ul className="space-y-1.5">
            {bill.lines.map((line) => (
              <li key={line.id} className="flex justify-between gap-4">
                <span className="min-w-0">
                  {line.name} <span className="text-muted">{line.quantity}</span>
                </span>
                <span className="shrink-0">{formatRupees(line.amount)}</span>
              </li>
            ))}
          </ul>
          {photos?.map(({ url, isPdf }) =>
            isPdf ? (
              <a key={url} href={url} target="_blank" rel="noreferrer" className="mt-3 block py-2 font-semibold text-accent underline underline-offset-4">
                Open the PDF
              </a>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={url} src={url} alt={`Bill from ${bill.store}`} className="mt-3 w-full rounded-xl" />
            )
          )}
          {photos?.length === 0 && (
            <p className="mt-3 text-muted">There is no photo on this device. Photos stay where they were added.</p>
          )}
          <div className="mt-4 flex gap-3">
            {!photos && (
              <Button onClick={showPhotos}>
                <ImageIcon className="h-4 w-4" /> Show photo
              </Button>
            )}
            <Button variant="danger" onClick={onDelete}>
              <Trash2 className="h-4 w-4" /> Delete bill
            </Button>
          </div>
        </div>
      )}
    </li>
  );
}
