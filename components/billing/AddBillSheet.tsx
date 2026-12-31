"use client";

import { ChangeEvent, ReactNode, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, FileUp, Loader2, PencilLine, Plus, Trash2 } from "lucide-react";
import { MonthlyItem } from "@/types";
import { monthLabel } from "@/lib/months";
import { Bill, BillLine, PriceContext, estimateItem, looksWrong } from "@/lib/pricing/bills";
import { priceKey } from "@/lib/pricing/price-book";
import { cn, formatRupees } from "@/lib/utils";
import { BillScanError, ScannedBill, createLine, localDate, prepareBillFiles, scanBill } from "@/services/bill-scan";
import ConfirmDialog from "@/components/ConfirmDialog";
import { Button } from "@/components/ui/Button";
import { Sheet } from "@/components/ui/Sheet";

interface AddBillSheetProps {
  month: string;
  items: MonthlyItem[];
  bills: Bill[];
  prices: PriceContext;
  onClose: () => void;
  onOpenSettings: () => void;
  onSave: (bill: Bill, photos: Blob[]) => void;
}

/** Amounts stay as text while typing, so "12." and "" are possible. */
type DraftLine = Omit<BillLine, "amount"> & { amount: string };
type Draft = Omit<ScannedBill, "lines" | "total"> & { total: string; lines: DraftLine[] };

const amountText = (value: number) => (value ? String(value) : "");
const toNumber = (text: string) => {
  const value = Number(text.replace(/[,₹\s]/g, ""));
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const PICKER =
  "flex h-14 w-full cursor-pointer items-center justify-center gap-2 rounded-xl text-lg font-semibold transition focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-accent";

export default function AddBillSheet({
  month, items, bills, prices, onClose, onOpenSettings, onSave,
}: AddBillSheetProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [photos, setPhotos] = useState<Blob[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<BillScanError | null>(null);
  const [discarding, setDiscarding] = useState(false);
  const closed = useRef(false);

  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  const scan = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = ""; // so the same photo can be picked again
    if (chosen.length === 0) return;
    setError(null);
    setScanning(true);
    try {
      const prepared = await prepareBillFiles(chosen);
      setPhotos(prepared);
      const result = await scanBill(prepared, items);
      if (closed.current) return;
      setDraft({
        ...result,
        total: amountText(result.total),
        lines: result.lines.map((line) => ({ ...line, amount: amountText(line.amount) })),
      });
    } catch (e) {
      console.error("Bill scan failed:", e);
      setError(e instanceof BillScanError ? e : new BillScanError("The bill could not be read. Try again."));
    } finally {
      setScanning(false);
    }
  };

  const typeIn = () =>
    setDraft({
      store: "",
      date: localDate(),
      total: "",
      lines: items.map((item) => ({
        ...createLine({ name: item.name || item.marathiName, quantity: item.quantity || "1", itemId: item.id }),
        amount: "",
      })),
    });

  const updateLine = (id: string, changes: Partial<DraftLine>) =>
    setDraft(
      (now) => now && { ...now, lines: now.lines.map((line) => (line.id === id ? { ...line, ...changes } : line)) }
    );

  if (!draft) {
    return (
      <Sheet open onClose={onClose} title="Add a bill" subtitle={`For ${monthLabel(month)}`} testId="add-bill">
        {scanning ? (
          <div role="status" className="flex flex-col items-center gap-3 py-12 text-center">
            <Loader2 className="h-9 w-9 animate-spin text-accent" />
            <p className="text-lg font-semibold">Reading the bill</p>
            <p className="text-muted">A long bill can take up to a minute.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {error && (
              <div role="alert" className="rounded-xl bg-danger-soft px-4 py-3 text-danger">
                <p>{error.message}</p>
                {error.needsKey && (
                  <button type="button" onClick={onOpenSettings} className="min-h-11 font-semibold underline underline-offset-4">
                    Open Settings
                  </button>
                )}
              </div>
            )}
            <label className={cn(PICKER, "bg-accent text-accent-ink")}>
              <Camera className="h-5 w-5" /> Take a photo
              <input type="file" accept="image/*" capture="environment" onChange={scan} className="sr-only" />
            </label>
            <label className={cn(PICKER, "bg-raised")}>
              <FileUp className="h-5 w-5" /> Upload photos or PDF
              <input
                data-testid="bill-upload"
                type="file"
                accept="image/*,application/pdf"
                multiple
                onChange={scan}
                className="sr-only"
              />
            </label>
            <Button size="lg" className="w-full" onClick={typeIn}>
              <PencilLine className="h-5 w-5" /> Type it in
            </Button>
            <p className="pt-1 text-muted">
              For a long bill, photograph it in parts and upload them together. Google Gemini reads the photo, or FastRouter when Gemini is not available. The copy
              you can open later stays on this device.
            </p>
          </div>
        )}
      </Sheet>
    );
  }

  const lines: BillLine[] = draft.lines.map((line) => ({ ...line, amount: toNumber(line.amount) }));
  const linesTotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const total = toNumber(draft.total) || linesTotal;
  const gap = total - linesTotal;
  const duplicate = total > 0 && bills.some((bill) => bill.date === draft.date && Math.abs(bill.total - total) < 0.5);

  const save = () =>
    onSave(
      {
        id: createLine().id,
        monthKey: month,
        store: draft.store.trim() || "Shop",
        date: draft.date || localDate(),
        total,
        createdAt: new Date().toISOString(),
        lines: lines
          .filter((line) => line.amount > 0)
          .map((line) => {
            const item = items.find((candidate) => candidate.id === line.itemId);
            return {
              ...line,
              name: line.name.trim() || item?.name || "Item",
              itemKey: priceKey(item ?? { name: line.name }),
              ...(item ? { estimated: estimateItem(item, prices).total } : {}),
            };
          }),
      },
      photos
    );

  return (
    <>
      <Sheet
        open
        full
        onClose={() => setDiscarding(true)}
        title="Check the bill"
        subtitle={`For ${monthLabel(month)}`}
        testId="check-bill"
        footer={
          <div className="flex items-center justify-between gap-4">
            <p>
              <span className="block text-muted">Bill total</span>
              <span data-testid="bill-total" className="text-2xl font-extrabold leading-tight">
                {formatRupees(total)}
              </span>
            </p>
            <Button variant="primary" size="lg" onClick={save} disabled={total <= 0}>
              Save bill
            </Button>
          </div>
        }
      >
        <div className="grid grid-cols-2 gap-3">
          <Field label="Shop" className="col-span-2">
            <input
              className="field"
              value={draft.store}
              placeholder="Reliance Fresh"
              onChange={(event) => setDraft({ ...draft, store: event.target.value })}
            />
          </Field>
          <Field label="Date">
            <input
              type="date"
              className="field"
              value={draft.date}
              max={localDate()}
              onChange={(event) => setDraft({ ...draft, date: event.target.value })}
            />
          </Field>
          <Field label="Total paid (₹)">
            <input
              inputMode="decimal"
              className="field"
              value={draft.total}
              placeholder={linesTotal ? String(Math.round(linesTotal)) : "0"}
              onChange={(event) => setDraft({ ...draft, total: event.target.value })}
            />
          </Field>
        </div>

        <div className="mt-3 space-y-2">
          {duplicate && (
            <Note>A bill with this date and total is already saved. Saving it again counts it twice.</Note>
          )}
          {linesTotal > 0 && Math.abs(gap) > Math.max(5, total * 0.02) && (
            <Note>
              The items add up to {formatRupees(linesTotal)}, which is {formatRupees(Math.abs(gap))}{" "}
              {gap > 0
                ? "less than the total. An item may be missing."
                : "more than the total. That is fine if the bill had a discount."}
            </Note>
          )}
        </div>

        <ul className="mt-4 divide-y divide-line border-y border-line">
          {draft.lines.map((line, i) => (
            <li key={line.id} data-testid="bill-line" className="space-y-2 py-4">
              <div className="flex gap-2">
                <input
                  aria-label="Item on the bill"
                  className="field font-semibold"
                  value={line.name}
                  placeholder="Item"
                  onChange={(event) => updateLine(line.id, { name: event.target.value })}
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-12 text-muted"
                  aria-label={`Remove ${line.name || "item"}`}
                  onClick={() => setDraft({ ...draft, lines: draft.lines.filter((other) => other.id !== line.id) })}
                >
                  <Trash2 className="h-5 w-5" />
                </Button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  aria-label="Quantity"
                  className="field"
                  value={line.quantity}
                  placeholder="500 gm"
                  onChange={(event) => updateLine(line.id, { quantity: event.target.value })}
                />
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">₹</span>
                  <input
                    aria-label="Amount paid"
                    inputMode="decimal"
                    className="field pl-8"
                    value={line.amount}
                    onChange={(event) => updateLine(line.id, { amount: event.target.value })}
                  />
                </div>
              </div>
              <select
                aria-label="Item on your list"
                className="field"
                value={line.itemId ?? ""}
                onChange={(event) =>
                  updateLine(line.id, { itemId: event.target.value ? Number(event.target.value) : undefined })
                }
              >
                <option value="">Not on the list</option>
                {items.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.marathiName} ({item.name})
                  </option>
                ))}
              </select>
              {looksWrong(lines[i]) && <Note>This price looks unusual. Check the amount and the quantity.</Note>}
            </li>
          ))}
        </ul>
        <Button
          className="mt-4 w-full"
          onClick={() => setDraft({ ...draft, lines: [...draft.lines, { ...createLine(), amount: "" }] })}
        >
          <Plus className="h-5 w-5" /> Add an item
        </Button>
      </Sheet>
      <ConfirmDialog
        open={discarding}
        title="Close without saving?"
        message="This bill has not been saved yet."
        confirmText="Close"
        onConfirm={onClose}
        onCancel={() => setDiscarding(false)}
      />
    </>
  );
}

function Field({ label, className, children }: { label: string; className?: string; children: ReactNode }) {
  return (
    <label className={className}>
      <span className="mb-1.5 block font-semibold">{label}</span>
      {children}
    </label>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <p className="flex gap-2 rounded-xl bg-surface px-3.5 py-2.5">
      <AlertTriangle className="mt-1 h-4 w-4 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
