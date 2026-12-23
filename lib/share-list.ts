import { MonthData, MonthlyItem, TotalOf } from "@/types";
import { sortCategories } from "./categories";
import { monthLabel } from "./months";
import { formatRupees, groupBy } from "./utils";

/** The month's list as plain text, ready for WhatsApp. */
export function listAsText(month: string, data: MonthData, totalOf: TotalOf): string {
  const line = (item: MonthlyItem) => {
    const total = totalOf(item);
    return [
      `${item.checked ? "✓" : "•"} ${item.marathiName}`,
      item.name !== item.marathiName ? ` (${item.name})` : "",
      item.quantity ? ` - ${item.quantity}` : "",
      total !== undefined ? ` - ${formatRupees(total)}` : "",
    ].join("");
  };
  const section = (title: string, items: MonthlyItem[]) =>
    items.length ? [`*${title}*`, ...items.map(line), ""] : [];

  const pending = data.items.filter((item) => !item.checked);
  const groups = groupBy(pending, (item) => item.category || "Other");
  const total = data.items.reduce((sum, item) => sum + (totalOf(item) ?? 0), 0);

  return [
    `MonthBasket, ${monthLabel(month)}`,
    "",
    ...sortCategories(Object.keys(groups)).flatMap((category) => section(category, groups[category])),
    ...section(
      "Bought",
      data.items.filter((item) => item.checked)
    ),
    ...(total > 0 ? [`Estimated total: ${formatRupees(total)}`] : []),
  ]
    .join("\n")
    .trim();
}

/** Opens the phone's share menu, or downloads a text file where there is none. */
export async function shareList(month: string, data: MonthData, totalOf: TotalOf) {
  const text = listAsText(month, data, totalOf);
  if (navigator.share) {
    try {
      await navigator.share({ text });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `monthbasket-${month}.txt`;
  link.click();
  URL.revokeObjectURL(url);
}
