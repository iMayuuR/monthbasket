"use client";

import { useEffect } from "react";

export interface ToastMessage {
  text: string;
  tone?: "normal" | "error";
  action?: { label: string; run: () => void };
}

export default function Toast({ toast, onClose }: { toast: ToastMessage | null; onClose: () => void }) {
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(onClose, toast.action || toast.tone === "error" ? 6000 : 2500);
    return () => clearTimeout(timer);
  }, [toast, onClose]);

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(6rem+env(safe-area-inset-bottom))] z-[60] flex justify-center"
    >
      {toast && (
        <div
          data-testid="toast"
          className={`pointer-events-auto flex animate-sheet-in items-center gap-4 rounded-xl px-4 py-3 font-semibold shadow-lg ${
            toast.tone === "error" ? "bg-danger text-bg" : "bg-ink text-bg"
          }`}
        >
          <span>{toast.text}</span>
          {toast.action && (
            <button
              type="button"
              className="-my-3 -mr-2 px-2 py-3 underline underline-offset-4"
              onClick={() => {
                toast.action?.run();
                onClose();
              }}
            >
              {toast.action.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}
