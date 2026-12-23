"use client";

import { FormEvent, useState } from "react";
import { useAuth } from "@/hooks/useAuth";
import { Logo, Wordmark } from "./Logo";
import { Button } from "./ui/Button";

export default function LoginScreen() {
  const { login } = useAuth();
  const [password, setPassword] = useState("");
  const [wrong, setWrong] = useState(false);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setWrong(!login(password));
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-sm flex-col justify-center px-6 py-10">
      <Logo className="mb-6 h-24 w-24" />
      <h1>
        <Wordmark className="text-4xl" />
      </h1>
      <p className="mb-8 mt-1 text-lg text-muted">महिन्याची किराणा यादी</p>
      <form onSubmit={submit}>
        <label htmlFor="password" className="mb-1.5 block font-semibold">
          Family password
        </label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          className="field"
          value={password}
          onChange={(event) => {
            setPassword(event.target.value);
            setWrong(false);
          }}
          aria-invalid={wrong}
          aria-describedby={wrong ? "password-error" : undefined}
        />
        {wrong && (
          <p id="password-error" role="alert" className="mt-2 font-semibold text-danger">
            That password is not right. Try again.
          </p>
        )}
        <Button type="submit" variant="primary" size="lg" className="mt-5 w-full" disabled={!password}>
          Open list
        </Button>
      </form>
    </main>
  );
}
