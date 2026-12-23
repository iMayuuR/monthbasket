"use client";

import { useStoredState } from "./useStoredState";

/** Both roles share the same data. The role only decides which tools are in front. */
export type Role = "maker" | "shopper";

export const ROLES: Record<Role, { name: string; marathi: string }> = {
  maker: { name: "List Maker", marathi: "यादी बनवा" },
  shopper: { name: "Shopper", marathi: "खरेदी करा" },
};

/** The role chosen on this device, or null until someone picks one. */
export const useRole = () => useStoredState<Role | null>("monthbasket_role", null);
