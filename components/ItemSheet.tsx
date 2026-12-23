"use client";

import { useEffect, useState } from "react";
import { Trash2 } from "lucide-react";
import { MonthlyItem, TotalOf } from "@/types";
import { quantityOptions } from "@/lib/quantities";
import { priceUnit } from "@/lib/pricing/line-total";
import { formatRupees } from "@/lib/utils";
import QuantityPicker from "./QuantityPicker";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface ItemSheetProps {
  item: MonthlyItem | undefined;
  totalOf: TotalOf;
  onClose: () => void;
  onQuantity: (item: MonthlyItem, quantity: string) => void;
  onPrice: (item: MonthlyItem, price: number | undefined) => void;
  onRemove: (item: MonthlyItem) => void;
}

/** Quantity and price of one entry in the month's list. */
export default function ItemSheet({ item, onClose, ...handlers }: ItemSheetProps) {
  if (!item) return null;
  return (
    <Sheet open onClose={onClose} title={item.marathiName} subtitle={item.name} testId="item-sheet">
      <ItemFields key={item.id} item={item} onClose={onClose} {...handlers} />
    </Sheet>
  );
}

function ItemFields({ item, totalOf, onClose, onQuantity, onPrice, onRemove }: ItemSheetProps & { item: MonthlyItem }) {
  const [price, setPrice] = useState(item.price?.toString() ?? "");
  const [options, setOptions] = useState<string[]>([]);
  const unit = priceUnit(item.quantity);
  const total = totalOf(item);

  // Options are read once, so the buttons don't move under the finger after a choice.
  useEffect(() => {
    setOptions(
      quantityOptions({
        id: item.catalogItemId ?? item.id,
        marathiName: item.marathiName,
        englishName: item.name,
        category: item.category ?? "Other",
        typicalQuantity: item.quantity,
      })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.id]);

  const changePrice = (text: string) => {
    setPrice(text);
    const value = parseFloat(text);
    onPrice(item, Number.isFinite(value) && value >= 0 ? value : undefined);
  };

  return (
    <>
      <QuantityPicker options={options} value={item.quantity} onPick={(quantity) => onQuantity(item, quantity)} />

      <label htmlFor="item-price" className="mb-1.5 mt-6 block font-semibold">
        Price for 1 {unit}
      </label>
      <div className="flex items-center gap-3">
        <div className="relative flex-1">
          <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-muted">₹</span>
          <input
            id="item-price"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            className="field pl-8"
            value={price}
            onChange={(event) => changePrice(event.target.value)}
          />
        </div>
        {total !== undefined && (
          <p data-testid="item-total" className="min-w-24 text-right">
            <span className="block text-sm text-muted">{item.quantity}</span>
            <span className="text-xl font-bold">{formatRupees(total)}</span>
          </p>
        )}
      </div>

      <div className="mt-6 flex gap-3">
        <Button variant="danger" onClick={() => onRemove(item)} data-testid="remove-item">
          <Trash2 className="h-4 w-4" /> Remove
        </Button>
        <Button variant="primary" className="flex-1" onClick={onClose}>
          Done
        </Button>
      </div>
    </>
  );
}
