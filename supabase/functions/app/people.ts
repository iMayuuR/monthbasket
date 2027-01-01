import { AppError, clean, rpc, supabase } from "./server.ts";

/**
 * Starting or joining a family without an email. The person gets a real account with a made-up address and a
 * random password, which the phone keeps. They can move to a Google or email login later.
 */

const random = (bytes: number) =>
  Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");

/** Network addresses are only compared, so a fingerprint is enough and the address itself is not kept. */
async function visitor(request: Request): Promise<string> {
  const address = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0] ?? "";
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`monthbasket ${address.trim()}`));
  return Array.from(new Uint8Array(hash).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

async function withNewGuest(name: string, enter: (id: string) => Promise<unknown>) {
  const email = `${random(12)}@guest.monthbasket.invalid`;
  const password = random(24);
  const { id } = await supabase("/auth/v1/admin/users", "POST", {
    email,
    password,
    email_confirm: true,
    user_metadata: { name },
  });
  try {
    await enter(id);
  } catch (error) {
    await supabase(`/auth/v1/admin/users/${id}`, "DELETE").catch(() => {});
    throw error;
  }
  return { email, password };
}

function person(body: any) {
  const name = clean(body.name, 40);
  if (!name) throw new AppError("name_missing");
  return { name, avatar: Math.min(99, Math.max(0, Math.round(Number(body.avatar) || 0))) };
}

export async function start(request: Request, body: any) {
  const { name, avatar } = person(body);
  if (!(await rpc("may_start", { who: await visitor(request) }))) throw new AppError("too_many_tries", 429);
  return withNewGuest(name, (id) =>
    rpc("start_family", { person: id, family_name: clean(body.family, 60), person_name: name, person_avatar: avatar })
  );
}

export async function join(request: Request, body: any) {
  const { name, avatar } = person(body);
  const family = await rpc("find_family", { code: clean(body.code, 40), who: await visitor(request) });
  if (family.error) throw new AppError(family.error, family.error === "too_many_tries" ? 429 : 400);
  return withNewGuest(name, (id) =>
    rpc("add_guest", { fid: family.family_id, person: id, person_name: name, person_avatar: avatar })
  );
}
