"use client";

import { useCallback, useMemo, useState } from "react";
import { MonthlyLists } from "@/types";
import { Bill, PriceContext, summarizeMonth } from "@/lib/pricing/bills";
import AddBillSheet from "./AddBillSheet";
import BillHistorySheet from "./BillHistorySheet";
import BillingCard from "./BillingCard";

interface BillingProps {
  monthKey: string;
  monthlyLists: MonthlyLists;
  bills: Bill[];
  prices: PriceContext;
  addBill: (bill: Bill, files: Blob[]) => Promise<boolean>;
  deleteBill: (id: string) => void;
  /** Ticks off list items that were found on a saved bill. */
  onItemsBought: (itemIds: number[]) => void;
  onOpenSettings: () => void;
  onMessage: (message: string) => void;
}

const NO_ITEMS: never[] = [];

export default function Billing({
  monthKey, monthlyLists, bills, prices, addBill, deleteBill, onItemsBought, onOpenSettings, onMessage,
}: BillingProps) {
  const [open, setOpen] = useState<"add" | "history" | null>(null);
  const close = useCallback(() => setOpen(null), []);
  const items = monthlyLists[monthKey]?.items ?? NO_ITEMS;

  const summary = useMemo(() => summarizeMonth(monthKey, items, bills, prices), [monthKey, items, bills, prices]);

  const history = useMemo(() => {
    const keys = new Set([
      ...Object.keys(monthlyLists).filter((key) => monthlyLists[key].items.length > 0),
      ...bills.map((bill) => bill.monthKey),
    ]);
    return [...keys]
      .sort()
      .reverse()
      .map((key) => summarizeMonth(key, monthlyLists[key]?.items ?? NO_ITEMS, bills, prices));
  }, [monthlyLists, bills, prices]);

  const [year, month] = monthKey.split("-").map(Number);
  const monthLabel = new Date(year, month - 1).toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  const handleSave = async (bill: Bill, files: Blob[]) => {
    close();
    onItemsBought(bill.lines.flatMap((line) => line.itemId ?? []));
    const photoSaved = await addBill(bill, files);
    onMessage(photoSaved ? "Bill saved. Prices updated." : "Bill saved, but this phone had no space for the photo.");
  };

  return (
    <>
      <BillingCard
        summary={summary}
        budget={monthlyLists[monthKey]?.totalBudget}
        onAddBill={() => setOpen("add")}
        onOpenHistory={() => setOpen("history")}
      />
      <AddBillSheet
        isOpen={open === "add"}
        monthKey={monthKey}
        monthLabel={monthLabel}
        items={items}
        bills={bills}
        prices={prices}
        onClose={close}
        onOpenSettings={onOpenSettings}
        onSave={handleSave}
      />
      <BillHistorySheet
        isOpen={open === "history"}
        months={history}
        bills={bills}
        onClose={close}
        onDeleteBill={(id) => {
          deleteBill(id);
          onMessage("Bill deleted");
        }}
      />
    </>
  );
}
