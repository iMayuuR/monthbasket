import "server-only";
import { AiError, AiRequest, parseJson, withSchema } from "./ai-error";

// gemini-2.5-flash stays as a second choice in case a key has no access to the first, or the first is busy.
const MODELS = [process.env.GEMINI_MODEL, "gemini-3.6-flash", "gemini-2.5-flash"].filter(
  (model): model is string => Boolean(model)
);

// NEXT_PUBLIC_GEMINI_API_KEY is the older name. It should be replaced, because Next.js
// copies NEXT_PUBLIC_ values into the browser bundle wherever client code uses them.
export const geminiKey = () => process.env.GEMINI_API_KEY || process.env.NEXT_PUBLIC_GEMINI_API_KEY || "";

/** Asks Gemini for JSON that follows `schema`, giving up at `deadline`. */
export async function askGemini<T>({ prompt, schema, files = [], search }: AiRequest, key: string, deadline: number): Promise<T> {
  const parts = [
    { text: search ? withSchema(prompt, schema) : prompt },
    ...files.map((file) => ({ inline_data: { mime_type: file.mimeType, data: file.base64 } })),
  ];

  let busy = false;
  let noQuota = false;
  for (const model of MODELS) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          contents: [{ role: "user", parts }],
          ...(search
            ? { tools: [{ google_search: {} }], generationConfig: { temperature: 0.2 } }
            : { generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2 } }),
        }),
        signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
        cache: "no-store",
      }
    );
    if (response.status === 404) continue;
    if (response.status === 503) {
      busy = true;
      continue;
    }
    // Free keys may search with some models and not with others.
    if (search && response.status === 429) {
      noQuota = true;
      continue;
    }
    if (!response.ok) {
      const body = await response.json().catch(() => null);
      console.error("Gemini error:", response.status, body?.error?.message);
      if (response.status === 429) throw new AiError("The AI limit is used up for now. Try again later.", 429);
      if ([400, 401, 403].includes(response.status) && /api key|permission/i.test(body?.error?.message ?? "")) {
        throw new AiError("Gemini did not accept the API key. Check it in Settings.", 401);
      }
      throw new AiError("Gemini could not answer. Try again in a minute.", 502);
    }
    const data = await response.json();
    if (search && !data.candidates?.[0]?.groundingMetadata?.groundingChunks?.length) {
      throw new AiError("AI could not look up prices online. Try again in a minute.", 502);
    }
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .map((part: { text?: string }) => part.text ?? "")
      .join("");
    try {
      return parseJson(text) as T;
    } catch {
      throw new AiError("Gemini sent an answer the app could not read. Try again.", 502);
    }
  }
  if (noQuota) throw new AiError("This Gemini key can't search online right now. Try again later.", 429);
  if (busy) throw new AiError("Gemini is busy right now. Try again in a minute.", 502);
  throw new AiError("No Gemini model is available for this key.", 502);
}
