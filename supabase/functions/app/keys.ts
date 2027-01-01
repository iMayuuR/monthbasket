import { checkPriceKey } from "./prices.ts";
import { ask, PROVIDERS } from "./providers.ts";
import { AppError, clean, rpc } from "./server.ts";

const PING = { type: "OBJECT", properties: { ok: { type: "BOOLEAN" } }, required: ["ok"] };

/** Tries the key with one small question, then keeps it for the whole family. */
export async function saveKey(user: string, body: any) {
  const key = clean(body.key, 400);
  const prices = body.kind === "prices";
  const provider = prices ? "quickcommerce" : String(body.provider);
  if (key.length < 12 || /\s/.test(key)) throw new AppError("bad_key");
  if (!prices && !PROVIDERS.includes(provider)) throw new AppError("unknown_provider");

  if (prices) await checkPriceKey(key);
  else await ask(provider, key, { prompt: 'Answer with {"ok": true}.', schema: PING }, Date.now() + 25_000);

  const saved = await rpc("save_key", {
    person: user, key_kind: prices ? "prices" : "ai", key_provider: provider, secret: key,
  });
  if (!saved) throw new AppError("owner_only", 403);
  return { provider, hint: key.slice(-4) };
}
