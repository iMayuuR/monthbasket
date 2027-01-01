"use client";

import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from "react";
import { isAuthRetryableFetchError, Session } from "@supabase/supabase-js";
import { BILL_PHOTOS_DB } from "@/lib/bill-photos";
import { supabase } from "@/lib/supabase";

export interface Family {
  id: string;
  name: string;
  /** Only members can read it. */
  inviteCode?: string;
  role: "owner" | "member";
}

export interface Member {
  userId: string;
  name: string;
  role: "owner" | "member";
  you: boolean;
}

/**
 * local: no cloud is set up, so the list stays on this device and needs no login.
 * signed-out: show the login screen.
 * no-family: signed in, but not yet in a family.
 * ready: signed in and in a family; the lists can open.
 * unreachable: signed in, but the family could not be read and none is saved on this device.
 */
export type AuthStatus = "loading" | "local" | "signed-out" | "no-family" | "ready" | "unreachable";

interface AuthContextType {
  status: AuthStatus;
  email?: string;
  family?: Family;
  signIn: (email: string, password: string) => Promise<void>;
  /** Returns true when Supabase wants the email confirmed before the first sign in. */
  signUp: (email: string, password: string, name: string) => Promise<{ confirmEmail: boolean }>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  joinFamily: (code: string) => Promise<void>;
  createFamily: (name: string) => Promise<void>;
  loadMembers: () => Promise<Member[]>;
  newInviteCode: () => Promise<string>;
  /** Tries to read the family again, after it could not be reached. */
  retry: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth needs an AuthProvider");
  return context;
}

/** The family, kept on the device so the list opens in a shop with no signal. */
const FAMILY_KEY = "monthbasket_family";
/** Which family the lists saved on this device belong to. Lists from before login were 'default_user'. */
const OWNER_KEY = "monthbasket_data_owner";
const LEGACY_OWNER = "default_user";
/** Kept when the device is cleared. */
const KEEP = ["theme"];

interface SavedFamily extends Family {
  userId: string;
}

function readSaved(userId: string): Family | undefined {
  try {
    const saved = JSON.parse(localStorage.getItem(FAMILY_KEY) ?? "null") as SavedFamily | null;
    if (saved?.userId !== userId) return undefined;
    const { userId: _, ...family } = saved;
    return family;
  } catch {
    return undefined;
  }
}

/** Removes every list, setting and bill photo from this device. Supabase's own login is left alone. */
function clearDevice() {
  for (const key of Object.keys(localStorage)) {
    if (!KEEP.includes(key) && !key.startsWith("sb-")) localStorage.removeItem(key);
  }
  try {
    indexedDB.deleteDatabase(BILL_PHOTOS_DB);
  } catch {}
}

/** The lists on this device must never be merged into another family's cloud. */
function claimDevice(familyId: string) {
  const owner = localStorage.getItem(OWNER_KEY) ?? LEGACY_OWNER;
  if (owner !== familyId) clearDevice();
  localStorage.setItem(OWNER_KEY, familyId);
}

/** Turns Supabase's messages into words a family member understands. */
export function friendlyError(error: unknown): string {
  const text = error instanceof Error ? error.message : String((error as any)?.message ?? error ?? "");
  if (/invalid login credentials/i.test(text)) return "That email or password is not right.";
  if (/email not confirmed/i.test(text)) return "Open the link in the email we sent you first, then sign in.";
  if (/already registered|already exists/i.test(text)) return "This email already has an account. Sign in instead.";
  if (/password should be at least|weak password/i.test(text)) return "Use a password with at least 8 characters.";
  if (/rate limit|too many/i.test(text)) return "Too many tries. Wait a few minutes and try again.";
  if (/fetch|network|failed to load/i.test(text)) return "No internet connection. Try again.";
  if (/family code is not right/i.test(text)) return "That family code is not right. Check it and try again.";
  if (/already in (another|a) family/i.test(text)) return "You are already in a family.";
  return text || "Something went wrong. Try again.";
}

function toFamily(row: any, role: Family["role"]): Family {
  return { id: row.id, name: row.name, inviteCode: row.invite_code ?? undefined, role };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>(supabase ? "loading" : "local");
  const [session, setSession] = useState<Session | null>(null);
  const [family, setFamily] = useState<Family>();
  const userId = session?.user.id;
  const userRef = useRef<string>();
  userRef.current = userId;

  const applyFamily = useCallback((uid: string, next: Family | undefined) => {
    if (userRef.current !== uid) return;
    if (next) {
      claimDevice(next.id);
      localStorage.setItem(FAMILY_KEY, JSON.stringify({ ...next, userId: uid }));
    } else {
      localStorage.removeItem(FAMILY_KEY);
    }
    setFamily(next);
    setStatus(next ? "ready" : "no-family");
  }, []);

  /** Reads the person's family from the cloud. Offline, the saved one is used. */
  const refreshFamily = useCallback(
    async (uid: string) => {
      if (!supabase) return;
      const { data, error } = await supabase
        .from("family_members")
        .select("role, families(id, name, invite_code)")
        .eq("user_id", uid)
        .maybeSingle();
      if (error) {
        const saved = readSaved(uid);
        if (userRef.current !== uid) return;
        setFamily(saved);
        // Without the cloud and without a saved family there is nothing to open yet.
        setStatus(saved ? "ready" : "unreachable");
        return;
      }
      const row = data as any;
      applyFamily(uid, row?.families ? toFamily(row.families, row.role) : undefined);
    },
    [applyFamily]
  );

  useEffect(() => {
    if (!supabase) return;
    const auth = supabase.auth;
    let cancelled = false;

    const apply = (next: Session | null) => {
      if (cancelled) return;
      setSession(next);
      userRef.current = next?.user.id;
      if (!next) {
        setFamily(undefined);
        setStatus("signed-out");
        return;
      }
      const saved = readSaved(next.user.id);
      if (saved) {
        setFamily(saved);
        setStatus("ready");
      }
      refreshFamily(next.user.id);
    };

    auth.getSession().then(({ data, error }) => {
      if (data.session) return apply(data.session);
      // Offline with an old token: Supabase keeps the login and renews it when the signal is back.
      if (error && isAuthRetryableFetchError(error)) {
        try {
          const stored = Object.keys(localStorage).find((key) => /^sb-.*-auth-token$/.test(key));
          const uid = stored && JSON.parse(localStorage.getItem(stored) ?? "null")?.user?.id;
          const saved = uid && readSaved(uid);
          if (saved) {
            userRef.current = uid;
            setFamily(saved);
            setStatus("ready");
            return;
          }
        } catch {}
      }
      apply(null);
    });

    const { data } = auth.onAuthStateChange((event, next) => {
      if (event === "SIGNED_IN" || event === "SIGNED_OUT") setTimeout(() => apply(next), 0);
      else if (next) setSession(next);
    });
    return () => {
      cancelled = true;
      data.subscription.unsubscribe();
    };
  }, [refreshFamily]);

  const client = () => {
    if (!supabase) throw new Error("Cloud sync is not set up");
    return supabase;
  };

  const signIn = async (email: string, password: string) => {
    const { error } = await client().auth.signInWithPassword({ email: email.trim(), password });
    if (error) throw new Error(friendlyError(error));
  };

  const signUp = async (email: string, password: string, name: string) => {
    const { data, error } = await client().auth.signUp({
      email: email.trim(),
      password,
      options: { data: { name: name.trim() }, emailRedirectTo: window.location.origin },
    });
    if (error) throw new Error(friendlyError(error));
    // Supabase hides whether an email is taken: such a sign up returns a user with no identities.
    if (data.user && data.user.identities?.length === 0) {
      throw new Error("This email already has an account. Sign in instead.");
    }
    return { confirmEmail: !data.session };
  };

  const resetPassword = async (email: string) => {
    const { error } = await client().auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    if (error) throw new Error(friendlyError(error));
  };

  const signOut = async () => {
    await client().auth.signOut({ scope: "local" }).catch(() => {});
    // The next person on this phone may be from another family.
    clearDevice();
    setFamily(undefined);
    setSession(null);
    setStatus("signed-out");
  };

  const displayName = () => String(session?.user.user_metadata?.name ?? "").trim() || null;

  const joinFamily = async (code: string) => {
    if (!userId) throw new Error("Sign in first.");
    const { data, error } = await client().rpc("join_family", { code, display_name: displayName() });
    if (error) throw new Error(friendlyError(error));
    await refreshFamily(userId);
    if (!data) throw new Error("That family code is not right. Check it and try again.");
  };

  const createFamily = async (name: string) => {
    if (!userId) throw new Error("Sign in first.");
    const { error } = await client().rpc("create_family", { family_name: name, display_name: displayName() });
    if (error) throw new Error(friendlyError(error));
    await refreshFamily(userId);
  };

  const familyId = family?.id;
  const loadMembers = useCallback(async (): Promise<Member[]> => {
    if (!familyId || !supabase) return [];
    const { data, error } = await supabase
      .from("family_members")
      .select("user_id, role, display_name, joined_at")
      .eq("family_id", familyId)
      .order("joined_at");
    if (error) throw new Error(friendlyError(error));
    return (data ?? []).map((row: any) => ({
      userId: row.user_id,
      name: row.display_name || "Family member",
      role: row.role,
      you: row.user_id === userId,
    }));
  }, [familyId, userId]);

  const newInviteCode = async () => {
    const { data, error } = await client().rpc("new_family_code");
    if (error) throw new Error(friendlyError(error));
    if (userId && family) applyFamily(userId, { ...family, inviteCode: String(data) });
    return String(data);
  };

  return (
    <AuthContext.Provider
      value={{
        status,
        email: session?.user.email,
        family,
        signIn,
        signUp,
        resetPassword,
        signOut,
        joinFamily,
        createFamily,
        loadMembers,
        newInviteCode,
        retry: async () => {
          if (userId) await refreshFamily(userId);
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}
