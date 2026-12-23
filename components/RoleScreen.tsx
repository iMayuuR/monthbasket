"use client";

import { useEffect, useRef, useState } from "react";
import { ROLES, Role } from "@/hooks/useRole";
import { cn } from "@/lib/utils";
import { Logo, Wordmark } from "./Logo";
import RoleAvatar from "./RoleAvatar";
import ThemeToggle from "./ThemeToggle";

/** How long the chosen picture grows before the list opens. */
const ZOOM_MS = 380;

export default function RoleScreen({ onChoose }: { onChoose: (role: Role) => void }) {
  const [chosen, setChosen] = useState<Role | null>(null);
  const choose = useRef(onChoose);
  choose.current = onChoose;

  useEffect(() => {
    if (!chosen) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const timer = setTimeout(() => choose.current(chosen), still ? 0 : ZOOM_MS);
    return () => clearTimeout(timer);
  }, [chosen]);

  return (
    <div
      data-testid="role-screen"
      className="flex min-h-[100dvh] flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
    >
      <header className="flex h-16 items-center gap-2.5 px-4 sm:h-20 sm:px-10">
        <Logo className="h-9 w-9" />
        <Wordmark className="flex-1 text-xl sm:text-2xl" />
        <ThemeToggle />
      </header>

      <main className="flex flex-1 flex-col items-center justify-center px-6 pb-24 pt-6 text-center">
        <div className={cn("transition duration-300", chosen && "opacity-0")}>
          <h1 className="text-4xl font-bold leading-tight sm:text-6xl">कोण वापरणार?</h1>
          <p className="mt-1 text-lg text-muted sm:text-2xl">Who&apos;s using MonthBasket?</p>
        </div>

        <div className="mt-10 flex w-full max-w-sm justify-center gap-5 sm:mt-14 sm:max-w-xl sm:gap-10">
          {(Object.keys(ROLES) as Role[]).map((role) => (
            <button
              key={role}
              type="button"
              disabled={chosen !== null}
              onClick={() => setChosen(role)}
              className={cn(
                "group min-w-0 flex-1 rounded-xl transition duration-300 ease-out focus-visible:outline-none",
                chosen === role && "scale-110",
                chosen && chosen !== role && "scale-90 opacity-0"
              )}
            >
              <RoleAvatar
                role={role}
                className="w-full rounded-xl ring-ink ring-offset-4 ring-offset-bg transition duration-200 group-hover:ring-4 group-focus-visible:ring-4 group-active:scale-95"
              />
              <span className="mt-4 block text-xl font-bold leading-tight sm:text-2xl">{ROLES[role].name}</span>
              <span className="block text-lg text-muted transition group-hover:text-ink">{ROLES[role].marathi}</span>
            </button>
          ))}
        </div>
      </main>
    </div>
  );
}
