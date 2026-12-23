"use client";

import { CloudOff, RefreshCw, Settings } from "lucide-react";
import { SyncStatus } from "@/hooks/useCloudSync";
import { Logo, Wordmark } from "./Logo";
import ThemeToggle from "./ThemeToggle";
import { Button } from "./ui/Button";

interface HeaderProps {
  syncStatus: SyncStatus;
  onOpenSettings: () => void;
}

export default function Header({ syncStatus, onOpenSettings }: HeaderProps) {
  return (
    <header data-testid="header" className="border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-4 sm:px-6">
        <Logo className="h-10 w-10" />
        <h1 className="flex-1">
          <Wordmark className="text-xl sm:text-2xl" />
        </h1>
        {syncStatus === "syncing" && <RefreshCw aria-label="Syncing" className="h-4 w-4 animate-spin text-muted" />}
        {syncStatus === "error" && (
          <Button size="sm" variant="danger" onClick={onOpenSettings}>
            <CloudOff className="h-4 w-4" /> Not synced
          </Button>
        )}
        <ThemeToggle />
        <Button variant="ghost" size="icon" aria-label="Settings" onClick={onOpenSettings}>
          <Settings className="h-5 w-5" />
        </Button>
      </div>
    </header>
  );
}
