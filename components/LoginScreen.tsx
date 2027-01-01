"use client";

import { FormEvent, useState } from "react";
import { Eye, EyeOff, MailCheck } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import AuthLayout, { FormError } from "./AuthLayout";
import { Button } from "./ui/Button";

type Mode = "sign-in" | "sign-up" | "reset";

const TEXT: Record<Mode, { title: string; subtitle: string; button: string }> = {
  "sign-in": { title: "Welcome back", subtitle: "Sign in to open your family's list.", button: "Sign in" },
  "sign-up": { title: "Create your account", subtitle: "Then join your family with its code.", button: "Create account" },
  reset: { title: "Forgot your password?", subtitle: "We'll email you a link to set a new one.", button: "Send the link" },
};

export default function LoginScreen() {
  const { signIn, signUp, resetPassword } = useAuth();
  const [mode, setMode] = useState<Mode>("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState<"confirm" | "reset">();

  const switchTo = (next: Mode) => {
    setMode(next);
    setError(undefined);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      if (mode === "sign-in") await signIn(email, password);
      if (mode === "reset") {
        await resetPassword(email);
        setSent("reset");
      }
      if (mode === "sign-up") {
        const { confirmEmail } = await signUp(email, password, name);
        if (confirmEmail) setSent("confirm");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthLayout title="Check your email" subtitle={<>We sent a link to <b className="text-ink">{email.trim()}</b>.</>}>
        <div className="flex items-start gap-3 rounded-2xl bg-accent-soft p-4">
          <MailCheck className="mt-0.5 h-6 w-6 shrink-0 text-accent" />
          <p>
            {sent === "confirm"
              ? "Open it on this phone to confirm your email, then come back and sign in."
              : "Open it on this phone to set a new password."}{" "}
            It can take a minute, and may land in spam.
          </p>
        </div>
        <Button
          size="lg"
          className="mt-6 w-full"
          onClick={() => {
            setSent(undefined);
            switchTo("sign-in");
          }}
        >
          Back to sign in
        </Button>
      </AuthLayout>
    );
  }

  const text = TEXT[mode];
  const ready = email.trim() && (mode === "reset" || password.length >= (mode === "sign-up" ? 8 : 1));

  return (
    <AuthLayout title={text.title} subtitle={text.subtitle}>
      {mode !== "reset" && (
        <div role="tablist" aria-label="Account" className="mb-5 grid grid-cols-2 rounded-xl bg-surface p-1">
          {(["sign-in", "sign-up"] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={mode === tab}
              onClick={() => switchTo(tab)}
              className={cn(
                "h-10 rounded-lg font-semibold transition",
                mode === tab ? "bg-bg text-ink shadow-sm" : "text-muted hover:text-ink"
              )}
            >
              {tab === "sign-in" ? "Sign in" : "New here"}
            </button>
          ))}
        </div>
      )}

      <form onSubmit={submit} noValidate aria-describedby={error ? "login-error" : undefined}>
        {mode === "sign-up" && (
          <div className="mb-4">
            <label htmlFor="name" className="mb-1.5 block font-semibold">
              Your name
            </label>
            <input
              id="name"
              className="field"
              autoComplete="name"
              placeholder="Aai, Mayur…"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        )}
        <label htmlFor="email" className="mb-1.5 block font-semibold">
          Email
        </label>
        <input
          id="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className="field"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
        {mode !== "reset" && (
          <>
            <div className="mb-1.5 mt-4 flex items-baseline justify-between">
              <label htmlFor="password" className="font-semibold">
                Password
              </label>
              {mode === "sign-in" && (
                <button type="button" className="text-sm font-semibold text-accent" onClick={() => switchTo("reset")}>
                  Forgot?
                </button>
              )}
            </div>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
                className="field pr-12"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
              <button
                type="button"
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword(!showPassword)}
                className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-muted hover:text-ink"
              >
                {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
              </button>
            </div>
            {mode === "sign-up" && <p className="mt-1.5 text-sm text-muted">At least 8 characters.</p>}
          </>
        )}

        <FormError id="login-error" message={error} />

        <Button type="submit" variant="primary" size="lg" className="mt-6 w-full" disabled={!ready || busy}>
          {busy ? "Please wait…" : text.button}
        </Button>
        {mode === "reset" && (
          <Button variant="ghost" className="mt-2 w-full" onClick={() => switchTo("sign-in")}>
            Back to sign in
          </Button>
        )}
      </form>
    </AuthLayout>
  );
}
