"use client";

import { Dispatch, SetStateAction, useEffect, useState } from "react";

/** State kept in localStorage. `loaded` turns true once the saved value has been read. */
export function useStoredState<T>(
  key: string,
  initial: T,
  read?: () => T
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    try {
      const stored = localStorage.getItem(key);
      if (read) setValue(read());
      else if (stored) setValue(JSON.parse(stored));
    } catch (error) {
      console.error(`Could not read "${key}":`, error);
    }
    setLoaded(true);
    // `read` only matters on first load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  useEffect(() => {
    if (!loaded) return;
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
      console.error(`Could not save "${key}":`, error);
    }
  }, [key, value, loaded]);

  return [value, setValue, loaded];
}
