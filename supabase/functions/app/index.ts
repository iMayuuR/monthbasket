import { useAi } from "./ai.ts";
import { saveKey } from "./keys.ts";
import { join, start } from "./people.ts";
import { updatePrices } from "./prices.ts";
import { AppError, signedInUser } from "./server.ts";

/**
 * Everything the Android app cannot do by itself: accounts without an email, the family's API keys, AI, and
 * market prices. Each request checks who is asking, so turn off "Verify JWT" for this function: people
 * without an account use `start` and `join`.
 */

const HEADERS = {
  "Content-Type": "application/json",
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
};
/** Photos of a long bill. The app makes them smaller than this. */
const MAX_BYTES = 6_000_000;

async function handle(request: Request): Promise<unknown> {
  if (request.method !== "POST") throw new AppError("not_found", 404);
  if (Number(request.headers.get("content-length")) > MAX_BYTES) throw new AppError("too_big", 413);
  const body = (await request.json().catch(() => null)) ?? {};
  switch (new URL(request.url).pathname.split("/").pop()) {
    case "start":
      return start(request, body);
    case "join":
      return join(request, body);
    case "key":
      return saveKey(await signedInUser(request), body);
    case "ai":
      return useAi(await signedInUser(request), body);
    case "prices":
      return updatePrices(await signedInUser(request), body);
    default:
      throw new AppError("not_found", 404);
  }
}

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response(null, { headers: HEADERS });
  try {
    return new Response(JSON.stringify(await handle(request)), { headers: HEADERS });
  } catch (error) {
    const known = error instanceof AppError;
    if (!known) console.error(error);
    return new Response(JSON.stringify({ error: known ? error.code : "server" }), {
      status: known ? error.status : 500,
      headers: HEADERS,
    });
  }
});
