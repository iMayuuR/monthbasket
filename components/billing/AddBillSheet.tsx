"use client";

import { ChangeEvent, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Camera, FileUp, Loader2, PencilLine, Plus, Trash2 } from "lucide-react";
import { MonthlyItem } from "@/types";
import { Bill, BillLine, PriceContext, estimateItem, formatRupees, looksWrong } from "@/lib/pricing/bills";
import { priceKey } from "@/lib/pricing/price-book";
import { ScannedBill, createLine, prepareBillFile, scanBill } from "@/services/bill-scan";
import { getGeminiApiKey } from "@/services/gemini";
import Sheet, { field, primaryButton, secondaryButton } from "./Sheet";

interface AddBillSheetProps {
  isOpen: boolean;
  monthKey: string;
  monthLabel: string;
  items: MonthlyItem[];
  bills: Bill[];
  prices: PriceContext;
  onClose: () => void;
  onOpenSettings: () => void;
  onSave: (bill: Bill, files: Blob[]) => void;
}

/** Amounts stay as text while typing so "12." and "" are possible. */
type DraftLine = Omit<BillLine, "amount"> & { amount: string };
type Draft = Omit<ScannedBill, "lines" | "total"> & { total: string; lines: DraftLine[] };

const toDraft = (scan: ScannedBill): Draft => ({
  ...scan,
  total: scan.total ? String(scan.total) : "",
  lines: scan.lines.map((line) => ({ ...line, amount: line.amount ? String(line.amount) : "" })),
});

const toNumber = (text: string) => {
  const value = Number(text);
  return Number.isFinite(value) && value > 0 ? value : 0;
};

const today = () => new Date().toLocaleDateString("en-CA");

export default function AddBillSheet({
  isOpen, monthKey, monthLabel, items, bills, prices, onClose, onOpenSettings, onSave,
}: AddBillSheetProps) {
  const [draft, setDraft] = useState<Draft | null>(null);
  const [files, setFiles] = useState<Blob[]>([]);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState("");
  const scanId = useRef(0);

  // Closing drops the draft and ignores any scan still on its way.
  useEffect(() => {
    if (isOpen) return;
    scanId.current += 1;
    setDraft(null);
    setFiles([]);
    setScanning(false);
    setError("");
  }, [isOpen]);

  const handleFiles = async (event: ChangeEvent<HTMLInputElement>) => {
    const chosen = Array.from(event.target.files ?? []);
    event.target.value = ""; // so the same photo can be picked again
    if (chosen.length === 0) return;
    const id = ++scanId.current;
    setError("");
    setScanning(true);
    try {
      const prepared = await Promise.all(chosen.map(prepareBillFile));
      if (id !== scanId.current) return;
      setFiles(prepared);
      const scan = await scanBill(prepared, items);
      if (id === scanId.current) setDraft(toDraft(scan));
    } catch (scanError) {
      if (id === scanId.current) setError((scanError as Error).message);
    } finally {
      if (id === scanId.current) setScanning(false);
    }
  };

  const startManual = () =>
    setDraft({
      store: "",
      date: today(),
      total: "",
      lines: items.map((item) => ({
        ...createLine({ name: item.name || item.marathiName, quantity: item.quantity || "1", itemId: item.id }),
        amount: "",
      })),
    });

  const updateLine = (id: string, changes: Partial<DraftLine>) =>
    setDraft((current) =>
      current && { ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...changes } : line)) }
    );

  const lines = useMemo<BillLine[]>(
    () => (draft?.lines ?? []).map((line) => ({ ...line, amount: toNumber(line.amount) })),
    [draft]
  );
  const linesTotal = lines.reduce((sum, line) => sum + line.amount, 0);
  const total = draft ? toNumber(draft.total) || linesTotal : 0;
  const gap = total - linesTotal;
  const isDuplicate =
    !!draft && bills.some((bill) => bill.date === draft.date && Math.abs(bill.total - total) < 0.5 && total > 0);

  const save = () => {
    if (!draft || total <= 0) return;
    onSave(
      {
        id: createLine().id,
        monthKey,
        store: draft.store.trim() || "Shop",
        date: draft.date || today(),
        total,
        createdAt: new Date().toISOString(),
        lines: lines
          .filter((line) => line.amount > 0)
          .map((line) => {
            const item = items.find((candidate) => candidate.id === line.itemId);
            return {
              ...line,
              itemKey: priceKey(item ?? { name: line.name }),
              estimated: item && estimateItem(item, prices).total,
            };
          }),
      },
      files
    );
  };

  const hasKey = isOpen && !!getGeminiApiKey();

  return (
    <Sheet
      isOpen={isOpen}
      title={draft ? "Check the bill" : `Add bill for ${monthLabel}`}
      onClose={onClose}
      footer={
        draft && (
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="text-xs text-gray-600 dark:text-gray-400">Bill total</p>
              <p className="text-xl font-bold">{formatRupees(total)}</p>
            </div>
            <button onClick={save} disabled={total <= 0} className={primaryButton}>
              Save bill
            </button>
          </div>
        )
      }
    >
      {!draft && scanning && (
        <div role="status" className="py-12 flex flex-col items-center gap-3 text-center">
          <Loader2 className="w-8 h-8 animate-spin text-primary-600 dark:text-primary-400" />
          <p className="font-semibold">Reading the bill</p>
          <p className="text-sm text-gray-600 dark:text-gray-400">A long bill can take up to a minute.</p>
        </div>
      )}

      {!draft && !scanning && (
        <div className="space-y-3">
          {error && (
            <p role="alert" className="p-3 rounded-lg text-sm bg-red-50 dark:bg-red-950/50 text-red-800 dark:text-red-300">
              {error}
            </p>
          )}
          {hasKey ? (
            <>
              <label className={`${primaryButton} w-full min-h-14 cursor-pointer`}>
                <Camera className="w-5 h-5" /> Take a photo
                <input type="file" accept="image/*" capture="environment" onChange={handleFiles} className="sr-only" />
              </label>
              <label className={`${secondaryButton} w-full min-h-14 cursor-pointer`}>
                <FileUp className="w-5 h-5" /> Upload photos or PDF
                <input
                  data-testid="bill-upload"
                  type="file"
                  accept="image/*,application/pdf"
                  multiple
                  onChange={handleFiles}
                  className="sr-only"
                />
              </label>
            </>
          ) : (
            <div className="p-4 rounded-xl bg-gray-100 dark:bg-neutral-900 text-sm">
              <p>Scanning reads the bill with Gemini, which needs an API key.</p>
              <button onClick={onOpenSettings} className="mt-2 min-h-11 font-semibold text-primary-700 dark:text-primary-300 underline">
                Add key in settings
              </button>
            </div>
          )}
          <button onClick={startManual} className={`${secondaryButton} w-full min-h-14`}>
            <PencilLine className="w-5 h-5" /> Type it in
          </button>
          {hasKey && (
            <p className="text-sm text-gray-600 dark:text-gray-400">
              For a long bill, take photos of each part and upload them together. The photo is sent to Google Gemini to
              be read, and a copy is kept only on this phone.
            </p>
          )}
        </div>
      )}

      {draft && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <label className="col-span-2 text-sm font-medium">
              Shop
              <input
                className={`${field} mt-1`}
                value={draft.store}
                placeholder="Reliance Fresh"
                onChange={(e) => setDraft({ ...draft, store: e.target.value })}
              />
            </label>
            <label className="text-sm font-medium">
              Date
              <input
                type="date"
                className={`${field} mt-1`}
                value={draft.date}
                max={today()}
                onChange={(e) => setDraft({ ...draft, date: e.target.value })}
              />
            </label>
            <label className="text-sm font-medium">
              Total paid (₹)
              <input
                inputMode="decimal"
                className={`${field} mt-1`}
                value={draft.total}
                placeholder={linesTotal ? String(Math.round(linesTotal)) : "0"}
                onChange={(e) => setDraft({ ...draft, total: e.target.value })}
              />
            </label>
          </div>

          {isDuplicate && (
            <Warning>A bill with this date and total is already saved. Saving again will count it twice.</Warning>
          )}
          {Math.abs(gap) > Math.max(5, total * 0.02) && linesTotal > 0 && (
            <Warning>
              The items add up to {formatRupees(linesTotal)}, {formatRupees(Math.abs(gap))}{" "}
              {gap > 0 ? "less than the total. An item may be missing." : "more than the total. This is fine if the bill had a discount."}
            </Warning>
          )}

          <ul className="divide-y divide-gray-200 dark:divide-neutral-800">
            {draft.lines.map((line, index) => (
              <li key={line.id} data-testid="bill-line" className="py-3 space-y-2">
                <div className="flex gap-2">
                  <input
                    aria-label="Item on bill"
                    className={field}
                    value={line.name}
                    placeholder="Item"
                    onChange={(e) => updateLine(line.id, { name: e.target.value })}
                  />
                  <button
                    aria-label={`Remove ${line.name || "item"}`}
                    onClick={() => setDraft({ ...draft, lines: draft.lines.filter((other) => other.id !== line.id) })}
                    className="shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-lg text-gray-500 hover:text-red-600 hover:bg-gray-100 dark:hover:bg-neutral-800"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-[1fr_1fr] sm:grid-cols-[1fr_1fr_2fr] gap-2">
                  <input
                    aria-label="Quantity"
                    className={field}
                    value={line.quantity}
                    placeholder="500 gm"
                    onChange={(e) => updateLine(line.id, { quantity: e.target.value })}
                  />
                  <input
                    aria-label="Amount paid"
                    inputMode="decimal"
                    className={field}
                    value={line.amount}
                    placeholder="₹"
                    onChange={(e) => updateLine(line.id, { amount: e.target.value })}
                  />
                  <select
                    aria-label="Item on your list"
                    className={`${field} col-span-2 sm:col-span-1`}
                    value={line.itemId ?? ""}
                    onChange={(e) => updateLine(line.id, { itemId: e.target.value ? Number(e.target.value) : undefined })}
                  >
                    <option value="">Not on the list</option>
                    {items.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.marathiName} ({item.name})
                      </option>
                    ))}
                  </select>
                </div>
                {looksWrong(lines[index]) && (
                  <Warning>This price looks unusual. Check the amount and quantity.</Warning>
                )}
              </li>
            ))}
          </ul>

          <button
            onClick={() => setDraft({ ...draft, lines: [...draft.lines, { ...createLine(), amount: "" }] })}
            className={`${secondaryButton} w-full`}
          >
            <Plus className="w-4 h-4" /> Add an item
          </button>
        </div>
      )}
    </Sheet>
  );
}

function Warning({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-2 p-2.5 rounded-lg text-sm bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200">
      <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
