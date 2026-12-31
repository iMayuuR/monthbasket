"use client";

import { useCallback, useEffect } from "react";
import { MonthData, MonthlyItem, MonthlyLists } from "@/types";
import { tidyEntry } from "@/lib/quantities";
import { useStoredState } from "./useStoredState";

const KEY = "grocery-monthly-lists";

function readLists(): MonthlyLists {
  const parsed = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, MonthData | MonthlyItem[]>;
  // The first version stored a bare array for each month.
  return Object.fromEntries(
    Object.entries(parsed).map(([month, data]) => [month, Array.isArray(data) ? { items: data } : data])
  );
}

export function useMonthlyLists() {
  const [lists, setLists, loaded] = useStoredState<MonthlyLists>(KEY, {}, readLists);

  // Wherever an entry came from, this device or the cloud, an impossible quantity is corrected here.
  useEffect(() => {
    const wrong = Object.values(lists).some((data) => data.items.some((item) => tidyEntry(item) !== item));
    if (!wrong) return;
    setLists((prev) =>
      Object.fromEntries(
        Object.entries(prev).map(([month, data]) => [month, { ...data, items: data.items.map(tidyEntry) }])
      )
    );
  }, [lists, setLists]);

  const updateMonth = useCallback(
    (month: string, change: (data: MonthData) => MonthData) =>
      setLists((prev) => ({ ...prev, [month]: change(prev[month] ?? { items: [] }) })),
    [setLists]
  );

  const addItems = (month: string, items: MonthlyItem[]) =>
    updateMonth(month, (data) => ({ ...data, items: [...data.items, ...items] }));

  const updateItem = (month: string, id: number, changes: Partial<MonthlyItem>) =>
    updateMonth(month, (data) => ({
      ...data,
      items: data.items.map((item) => (item.id === id ? { ...item, ...changes } : item)),
    }));

  const checkItems = (month: string, ids: Set<number | undefined>) =>
    updateMonth(month, (data) => ({
      ...data,
      items: data.items.map((item) => (ids.has(item.id) ? { ...item, checked: true } : item)),
    }));

  const removeItem = (month: string, id: number) =>
    updateMonth(month, (data) => ({ ...data, items: data.items.filter((item) => item.id !== id) }));

  const clearMonth = (month: string) => updateMonth(month, (data) => ({ ...data, items: [] }));

  const setBudget = (month: string, totalBudget: number | undefined) =>
    updateMonth(month, (data) => ({ ...data, totalBudget }));

  const createMonth = (month: string) => updateMonth(month, (data) => data);

  const deleteMonth = (month: string) =>
    setLists((prev) => {
      const { [month]: _removed, ...rest } = prev;
      return rest;
    });

  return {
    lists,
    setLists,
    loaded,
    addItems,
    updateItem,
    checkItems,
    removeItem,
    clearMonth,
    setBudget,
    createMonth,
    deleteMonth,
  };
}
