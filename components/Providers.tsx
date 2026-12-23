"use client";

import { ReactNode, useEffect } from "react";
import { AuthProvider } from "@/hooks/useAuth";

export function Providers({ children }: { children: ReactNode }) {
  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error) => console.error("Offline support failed:", error));
    }
  }, []);

  return <AuthProvider>{children}</AuthProvider>;
}
