export function monthKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function monthDate(key: string): Date {
  const [year, month] = key.split("-").map(Number);
  return new Date(year, month - 1, 1);
}

export function monthLabel(key: string, month: "short" | "long" = "long"): string {
  return monthDate(key).toLocaleDateString("en-IN", { month, year: "numeric" });
}

export function nextMonthKey(key: string): string {
  const date = monthDate(key);
  return monthKey(new Date(date.getFullYear(), date.getMonth() + 1, 1));
}
