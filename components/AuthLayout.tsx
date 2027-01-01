"use client";

import { ReactNode } from "react";
import { Logo, Wordmark } from "./Logo";
import ThemeToggle from "./ThemeToggle";

/** The frame of the sign-in and family screens: the mark on top, a card below. */
export default function AuthLayout({ title, subtitle, children }: { title: string; subtitle: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-[100dvh] flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <header className="flex h-16 items-center justify-end px-3">
        <ThemeToggle />
      </header>
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-6 pb-16">
        <div className="mb-8 flex items-center gap-3">
          <Logo className="h-14 w-14 shrink-0 drop-shadow-sm" />
          <div>
            <Wordmark className="block text-3xl leading-none" />
            <span className="text-muted">महिन्याची किराणा यादी</span>
          </div>
        </div>
        <h1 className="text-3xl font-bold leading-tight">{title}</h1>
        <p className="mb-6 mt-1 text-lg text-muted">{subtitle}</p>
        {children}
      </main>
    </div>
  );
}

export function FormError({ id, message }: { id: string; message?: string }) {
  if (!message) return null;
  return (
    <p id={id} role="alert" className="mt-3 rounded-xl bg-danger-soft px-3.5 py-2.5 font-semibold text-danger">
      {message}
    </p>
  );
}
