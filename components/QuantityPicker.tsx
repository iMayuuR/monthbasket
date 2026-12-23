"use client";

import { FormEvent, useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "./ui/Button";

interface QuantityPickerProps {
  options: string[];
  value?: string;
  onPick: (quantity: string) => void;
}

export default function QuantityPicker({ options, value, onPick }: QuantityPickerProps) {
  const [custom, setCustom] = useState("");
  const all = value && !options.includes(value) ? [value, ...options] : options;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (custom.trim()) onPick(custom.trim());
    setCustom("");
  };

  return (
    <div>
      <div role="group" aria-label="Quantity" className="grid grid-cols-3 gap-2">
        {all.map((quantity) => (
          <button
            key={quantity}
            type="button"
            aria-pressed={quantity === value}
            onClick={() => onPick(quantity)}
            className={cn(
              "min-h-12 rounded-xl px-2 py-1 font-semibold",
              quantity === value ? "bg-accent text-accent-ink" : "bg-surface hover:bg-raised"
            )}
          >
            {quantity}
          </button>
        ))}
      </div>
      <form onSubmit={submit} className="mt-3 flex gap-2">
        <input
          aria-label="Other quantity"
          placeholder="Other, like 3 kg"
          className="field"
          value={custom}
          onChange={(event) => setCustom(event.target.value)}
        />
        <Button type="submit" className="h-12" disabled={!custom.trim()}>
          Set
        </Button>
      </form>
    </div>
  );
}
