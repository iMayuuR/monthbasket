"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Crown, LogOut, RefreshCw, Share2, Sparkles, Users } from "lucide-react";
import { SyncStatus } from "@/hooks/useCloudSync";
import { Member, useAuth } from "@/hooks/useAuth";
import { getUserKey, hasServerKey, saveUserKey } from "@/services/ai";
import { Button } from "./ui/Button";
import { Sheet } from "./ui/Sheet";

interface SettingsSheetProps {
  onClose: () => void;
  syncStatus: SyncStatus;
  syncError?: string;
  onSync: () => void;
  /** When market prices were last updated, in milliseconds. */
  pricesUpdated?: number;
  onUpdatePrices: () => void;
}

const SYNC_TEXT: Record<SyncStatus, string> = {
  off: "Cloud sync is not set up. The list is saved on this device only.",
  syncing: "Syncing…",
  synced: "All changes are saved in the cloud.",
  error: "Changes are safe on this device but have not reached the cloud.",
};

export default function SettingsSheet({
  onClose,
  syncStatus,
  syncError,
  onSync,
  pricesUpdated,
  onUpdatePrices,
}: SettingsSheetProps) {
  const { status, family, email, signOut, loadMembers, newInviteCode } = useAuth();
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(false);
  const [serverKey, setServerKey] = useState<boolean>();

  useEffect(() => {
    setKey(getUserKey());
    setSaved(Boolean(getUserKey()));
    hasServerKey()
      .then(setServerKey)
      .catch(() => setServerKey(false));
  }, []);

  const save = () => {
    saveUserKey(key.trim());
    setSaved(Boolean(key.trim()));
  };

  return (
    <Sheet open onClose={onClose} title="Settings" testId="settings">
      <section>
        <h3 className="mb-1 text-lg font-bold">Prices</h3>
        <p className="text-muted">
          AI looks up today&apos;s prices online, and you approve them.
          {pricesUpdated && (
            <>
              {" "}
              Last updated{" "}
              {new Date(pricesUpdated).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}.
            </>
          )}
        </p>
        <Button variant="primary" className="mt-3" onClick={onUpdatePrices}>
          <Sparkles className="h-5 w-5" /> Update prices with AI
        </Button>
      </section>

      <section className="mt-7">
        <h3 className="mb-1 text-lg font-bold">Cloud sync</h3>
        <p className="text-muted">{SYNC_TEXT[syncStatus]}</p>
        {syncError && syncStatus === "error" && <p className="mt-1 break-words text-danger">{syncError}</p>}
        {syncStatus !== "off" && (
          <Button className="mt-3" onClick={onSync} disabled={syncStatus === "syncing"}>
            Sync now
          </Button>
        )}
      </section>

      <section className="mt-7">
        <h3 className="mb-1 text-lg font-bold">AI</h3>
        {serverKey ? (
          <p className="text-muted">AI is ready to use.</p>
        ) : (
          <>
            <label htmlFor="gemini-key" className="mb-2 block text-muted">
              Gemini API key, free from{" "}
              <a
                href="https://aistudio.google.com/apikey"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-accent underline underline-offset-4"
              >
                Google AI Studio
              </a>
            </label>
            <div className="flex gap-2">
              <input
                id="gemini-key"
                type="password"
                autoComplete="off"
                className="field"
                value={key}
                onChange={(event) => {
                  setKey(event.target.value);
                  setSaved(false);
                }}
              />
              <Button className="h-12" onClick={save} disabled={saved}>
                {saved ? "Saved" : "Save"}
              </Button>
            </div>
          </>
        )}
      </section>

      {status === "ready" && family && (
        <FamilySection
          familyName={family.name}
          code={family.inviteCode}
          owner={family.role === "owner"}
          email={email}
          loadMembers={loadMembers}
          newInviteCode={newInviteCode}
        />
      )}

      {status !== "local" && (
        <Button className="mt-8 w-full" onClick={signOut}>
          <LogOut className="h-5 w-5" /> Sign out
        </Button>
      )}
    </Sheet>
  );
}

const spaced = (code: string) => `${code.slice(0, 4)} ${code.slice(4)}`;

function FamilySection({
  familyName,
  code,
  owner,
  email,
  loadMembers,
  newInviteCode,
}: {
  familyName: string;
  code?: string;
  owner: boolean;
  email?: string;
  loadMembers: () => Promise<Member[]>;
  newInviteCode: () => Promise<string>;
}) {
  const [members, setMembers] = useState<Member[]>();
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    loadMembers()
      .then(setMembers)
      .catch(() => setMembers([]));
  }, [loadMembers]);

  const message = code
    ? `Join our MonthBasket family list: open ${window.location.origin}, create an account, and enter the family code ${spaced(code)}`
    : "";

  const copy = async () => {
    if (!code) return;
    await navigator.clipboard?.writeText(code).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const share = async () => {
    if (navigator.share) await navigator.share({ title: "MonthBasket", text: message }).catch(() => {});
    else copy();
  };

  const rotate = async () => {
    setBusy(true);
    setError(undefined);
    try {
      await newInviteCode();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="mt-7" data-testid="family-settings">
      <h3 className="mb-1 text-lg font-bold">Family</h3>
      <p className="text-muted">
        <b className="text-ink">{familyName}</b>. Only people in this family can see and change the list.
      </p>

      {code && (
        <div className="mt-3 rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-semibold text-muted">Family code</p>
          <div className="mt-1 flex items-center gap-2">
            <span data-testid="family-code" className="flex-1 font-mono text-2xl font-bold tracking-[0.2em]">
              {spaced(code)}
            </span>
            <Button size="icon" variant="ghost" aria-label={copied ? "Copied" : "Copy code"} onClick={copy}>
              {copied ? <Check className="h-5 w-5 text-accent" /> : <Copy className="h-5 w-5" />}
            </Button>
            <Button size="icon" variant="ghost" aria-label="Share invite" onClick={share}>
              <Share2 className="h-5 w-5" />
            </Button>
          </div>
          <p className="mt-1 text-sm text-muted">Share it only with family. They enter it after creating an account.</p>
          {owner && (
            <Button size="sm" variant="ghost" className="-ml-3 mt-2" onClick={rotate} disabled={busy}>
              <RefreshCw className={busy ? "h-4 w-4 animate-spin" : "h-4 w-4"} /> Make a new code
            </Button>
          )}
          {error && <p className="mt-1 text-danger">{error}</p>}
        </div>
      )}

      {members && members.length > 0 && (
        <ul className="mt-3 divide-y divide-line rounded-2xl border border-line" aria-label="Family members">
          {members.map((member) => (
            <li key={member.userId} className="flex items-center gap-3 px-4 py-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft font-bold text-accent">
                {member.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="flex-1 font-semibold">
                {member.name}
                {member.you && <span className="font-normal text-muted"> (you)</span>}
              </span>
              {member.role === "owner" && (
                <span className="flex items-center gap-1 text-sm text-muted">
                  <Crown className="h-4 w-4" /> Owner
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {members?.length === 0 && (
        <p className="mt-3 flex items-center gap-2 text-muted">
          <Users className="h-5 w-5" /> Members show here when you are online.
        </p>
      )}
      {email && <p className="mt-3 text-sm text-muted">Signed in as {email}.</p>}
    </section>
  );
}
