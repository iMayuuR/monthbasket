"use client";

import { FormEvent, useState } from "react";
import { CloudOff, Home, KeyRound } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import AuthLayout, { FormError } from "./AuthLayout";
import { Button } from "./ui/Button";

/** After the first sign in: join the family with its code, or start a new one. */
export default function FamilyScreen() {
  const { joinFamily, createFamily, signOut, email } = useAuth();
  const [starting, setStarting] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await (starting ? createFamily(name) : joinFamily(code));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  const cleanCode = code.replace(/[^A-Za-z0-9]/g, "");

  return (
    <AuthLayout
      title={starting ? "Start a family" : "Join your family"}
      subtitle={
        starting
          ? "You'll get a code to share with everyone at home."
          : "Ask whoever set up MonthBasket for the family code."
      }
    >
      <form onSubmit={submit} noValidate>
        {starting ? (
          <>
            <label htmlFor="family-name" className="mb-1.5 block font-semibold">
              Family name
            </label>
            <div className="relative">
              <Home className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
              <input
                id="family-name"
                className="field pl-11"
                placeholder="Patil family"
                maxLength={60}
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </div>
          </>
        ) : (
          <>
            <label htmlFor="family-code" className="mb-1.5 block font-semibold">
              Family code
            </label>
            <div className="relative">
              <KeyRound className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted" />
              <input
                id="family-code"
                className="field pl-11 font-mono text-xl uppercase tracking-[0.3em] placeholder:tracking-[0.3em]"
                placeholder="ABCD 2345"
                autoComplete="one-time-code"
                autoCapitalize="characters"
                spellCheck={false}
                maxLength={12}
                value={code}
                onChange={(event) => {
                  setCode(event.target.value);
                  setError(undefined);
                }}
              />
            </div>
          </>
        )}

        <FormError id="family-error" message={error} />

        <Button
          type="submit"
          variant="primary"
          size="lg"
          className="mt-6 w-full"
          disabled={busy || (starting ? !name.trim() : cleanCode.length < 8)}
        >
          {busy ? "Please wait…" : starting ? "Start family" : "Join family"}
        </Button>
      </form>

      <div className="mt-8 border-t border-line pt-5 text-center">
        <Button
          variant="ghost"
          onClick={() => {
            setStarting(!starting);
            setError(undefined);
          }}
        >
          {starting ? "I have a family code" : "Start a new family instead"}
        </Button>
        <p className="mt-4 text-sm text-muted">
          Signed in as {email}.{" "}
          <button type="button" className="font-semibold text-accent" onClick={signOut}>
            Sign out
          </button>
        </p>
      </div>
    </AuthLayout>
  );
}

/** Signed in, but the family could not be read, so the list cannot open yet. */
export function UnreachableScreen() {
  const { retry, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  return (
    <AuthLayout title="Can't reach your family" subtitle="Check the internet connection and try again.">
      <div className="flex items-start gap-3 rounded-2xl bg-surface p-4 text-muted">
        <CloudOff className="mt-0.5 h-6 w-6 shrink-0" />
        <p>The list opens without internet once this phone has opened it online.</p>
      </div>
      <Button
        variant="primary"
        size="lg"
        className="mt-6 w-full"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await retry();
          setBusy(false);
        }}
      >
        {busy ? "Trying…" : "Try again"}
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={signOut}>
        Sign out
      </Button>
    </AuthLayout>
  );
}
