"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Today's date. Phones keep an app in memory for days, so it is read again when the app comes back.
 * While `busy`, the old date stays, so the screen does not change under open work.
 */
export function useToday(busy: boolean, onNewDay: () => void): Date {
  const [today, setToday] = useState(() => new Date());
  const latest = useRef({ today, busy, onNewDay });
  latest.current = { today, busy, onNewDay };

  useEffect(() => {
    const check = () => {
      const { today, busy, onNewDay } = latest.current;
      const now = new Date();
      if (document.visibilityState !== "visible" || busy || now.toDateString() === today.toDateString()) return;
      setToday(now);
      onNewDay();
    };
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, []);

  return today;
}
