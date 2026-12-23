"use client";

import { ReactNode, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "./Button";

interface SheetProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Second line under the title. */
  subtitle?: ReactNode;
  /** Buttons to the left of the close button. */
  actions?: ReactNode;
  /** Stays in view below the scrolling content. */
  footer?: ReactNode;
  /** Fills the screen on phones, for long lists. */
  full?: boolean;
  testId?: string;
  children: ReactNode;
}

// Open sheets, topmost last. Escape closes only the topmost.
const stack: symbol[] = [];

/** A dialog that rises from the bottom on phones and sits in the middle on larger screens. */
export function Sheet({ open, ...props }: SheetProps) {
  if (!open || typeof document === "undefined") return null;
  return createPortal(<OpenSheet {...props} />, document.body);
}

function OpenSheet({ onClose, title, subtitle, actions, footer, full, testId, children }: Omit<SheetProps, "open">) {
  const titleId = useId();
  const panel = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const id = Symbol();
    const opener = document.activeElement as HTMLElement | null;
    stack.push(id);
    document.body.style.overflow = "hidden";
    if (!panel.current?.contains(document.activeElement)) panel.current?.focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (stack[stack.length - 1] !== id) return;
      if (event.key === "Escape") close.current();
      if (event.key === "Tab" && panel.current) {
        const focusable = panel.current.querySelectorAll<HTMLElement>(
          "button:not(:disabled), input:not(:disabled), select, a[href]"
        );
        const [first, last] = [focusable[0], focusable[focusable.length - 1]];
        const leaving = event.shiftKey
          ? document.activeElement === first || document.activeElement === panel.current
          : document.activeElement === last;
        if (leaving) {
          event.preventDefault();
          (event.shiftKey ? last : first)?.focus();
        }
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      stack.splice(stack.indexOf(id), 1);
      if (stack.length === 0) document.body.style.overflow = "";
      opener?.focus?.({ preventScroll: true });
    };
  }, []);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div data-testid="backdrop" className="absolute inset-0 animate-fade-in bg-black/60" onClick={onClose} />
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-testid={testId}
        className={cn(
          "relative flex w-full animate-sheet-in flex-col overflow-hidden border-line bg-bg outline-none sm:rounded-2xl sm:border",
          full ? "h-[100dvh] sm:h-[85vh] sm:max-w-2xl" : "max-h-[92dvh] rounded-t-2xl border-t sm:max-w-md"
        )}
      >
        <header className="flex items-start gap-2 px-4 pb-3 pt-4 sm:px-6">
          <div className="min-w-0 flex-1 self-center">
            <h2 id={titleId} className="text-xl font-bold leading-tight">
              {title}
            </h2>
            {subtitle && <p className="text-muted">{subtitle}</p>}
          </div>
          {actions}
          <Button variant="ghost" size="icon" aria-label="Close" onClick={onClose}>
            <X className="h-5 w-5" />
          </Button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pb-5 sm:px-6">{children}</div>
        {footer && (
          <footer className="border-t border-line px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
            {footer}
          </footer>
        )}
      </div>
    </div>
  );
}
