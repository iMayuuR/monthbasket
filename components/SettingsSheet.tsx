"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";
import { SyncStatus } from "@/hooks/useCloudSync";
import { useAuth } from "@/hooks/useAuth";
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
  const { logout } = useAuth();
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

      <Button className="mt-8 w-full" onClick={logout}>
        Lock the app
      </Button>
    </Sheet>
  );
}
