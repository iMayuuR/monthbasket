/** What every part of the function needs: errors the app understands, and the database. */

/** `code` is a word the app turns into a sentence in the person's language. */
export class AppError extends Error {
  constructor(readonly code: string, readonly status = 400) {
    super(code);
  }
}

export const env = (name: string) => Deno.env.get(name)?.trim() ?? "";

const url = env("SUPABASE_URL");
const secret = env("SUPABASE_SERVICE_ROLE_KEY") || JSON.parse(env("SUPABASE_SECRET_KEYS") || "{}").default || "";

/** Newer secret keys are not tokens, so they go in `apikey` only. */
const serverHeaders: Record<string, string> = {
  "Content-Type": "application/json",
  apikey: secret,
  ...(secret.startsWith("sb_") ? {} : { Authorization: `Bearer ${secret}` }),
};

export async function supabase(path: string, method = "GET", body?: unknown, headers: Record<string, string> = {}) {
  const response = await fetch(url + path, {
    method,
    headers: { ...serverHeaders, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : null;
}

/** Runs one of the `server_` functions of the database. */
export const rpc = (name: string, args: object) => supabase(`/rest/v1/rpc/server_${name}`, "POST", args);

/** Who is asking, checked with Supabase Auth. */
export async function signedInUser(request: Request): Promise<string> {
  const token = request.headers.get("authorization") ?? "";
  const response = await fetch(`${url}/auth/v1/user`, { headers: { apikey: secret, Authorization: token } });
  const user = response.ok ? await response.json() : null;
  if (!user?.id) throw new AppError("not_signed_in", 401);
  return user.id;
}

/** One line of text without odd spaces. */
export const clean = (value: unknown, max = 80) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
