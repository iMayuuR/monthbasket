import "server-only";
import { createClient } from "@supabase/supabase-js";
import { AiError } from "./ai-error";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

/**
 * The AI routes spend money, so only a signed-in member of a family may call them.
 * The check runs with the person's own token, so the database's row rules decide.
 */
export async function requireFamilyMember(request: Request): Promise<void> {
  if (!url || !anonKey) {
    // A copy with no cloud has no accounts to check. Never let that happen on the live site.
    if (process.env.NODE_ENV === "production" && process.env.ALLOW_AI_WITHOUT_LOGIN !== "yes") {
      throw new AiError("Sign-in is not set up on this server.", 503);
    }
    return;
  }
  const token = request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) throw new AiError("Sign in to use AI.", 403);

  const db = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: user, error } = await db.auth.getUser(token);
  if (error || !user.user) throw new AiError("Sign in again to use AI.", 403);

  const { data: member, error: memberError } = await db
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.user.id)
    .maybeSingle();
  if (memberError) throw new AiError("Could not check your family. Try again.", 502);
  if (!member) throw new AiError("Join your family to use AI.", 403);
}
