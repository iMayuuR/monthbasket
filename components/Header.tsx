"use client";

import { CloudOff, RefreshCw, Settings } from "lucide-react";
import { SyncStatus } from "@/hooks/useCloudSync";
import { ROLES, Role } from "@/hooks/useRole";
import { Logo, Wordmark } from "./Logo";
import RoleAvatar from "./RoleAvatar";
import ThemeToggle from "./ThemeToggle";
import { Button } from "./ui/Button";

interface HeaderProps {
  syncStatus: SyncStatus;
  onOpenSettings: () => void;
  role: Role;
  onSwitchRole: () => void;
}

export default function Header({ syncStatus, onOpenSettings, role, onSwitchRole }: HeaderProps) {
  return (
    <header data-testid="header" className="border-b border-line pt-[env(safe-area-inset-top)]">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2.5 px-4 sm:px-6">
        <Logo className="h-10 w-10" />
        <h1 className="flex-1">
          <Wordmark className="text-xl sm:text-2xl" />
        </h1>
        {syncStatus === "syncing" && <RefreshCw aria-label="Syncing" className="h-4 w-4 animate-spin text-muted" />}
        {syncStatus === "error" && (
          <Button size="sm" variant="danger" aria-label="Not synced" onClick={onOpenSettings}>
            <CloudOff className="h-4 w-4" /> <span className="hidden sm:inline">Not synced</span>
          </Button>
        )}
        <div className="-mr-1.5 flex">
          <ThemeToggle />
          <Button variant="ghost" size="icon" aria-label="Settings" onClick={onOpenSettings}>
            <Settings className="h-5 w-5" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Switch role, now ${ROLES[role].name}`}
            onClick={onSwitchRole}
            data-testid="switch-role"
          >
            <RoleAvatar role={role} className="h-8 w-8 rounded-md" />
          </Button>
        </div>
      </div>
    </header>
  );
}
