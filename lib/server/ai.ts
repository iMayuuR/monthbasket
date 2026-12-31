import "server-only";
import { AiError, AiRequest } from "./ai-error";
import { askFastRouter, fastRouterKey } from "./fastrouter";
import { askGemini, geminiKey } from "./gemini";

export { AiError };

/** Both routes may run for 60 seconds, so all tries together must end before that. */
const TIME_LIMIT = 55_000;
/** With a second service to turn to, Gemini may not use up all the time. */
const GEMINI_SHARE = 30_000;

export const hasServerAi = () => Boolean(geminiKey() || fastRouterKey());

/** Asks Gemini for JSON that follows `schema`, and FastRouter when Gemini fails. */
export async function generateJson<T>(
  request: AiRequest & {
    /** A Gemini key the user saved on their device, used when the server has none. */
    userKey?: string | null;
  }
): Promise<T> {
  const deadline = Date.now() + TIME_LIMIT;
  const gemini = geminiKey() || request.userKey;
  const backup = fastRouterKey();
  if (!gemini && !backup) throw new AiError("Add a Gemini API key in Settings to use AI.", 401);

  let geminiError: unknown;
  if (gemini) {
    try {
      return await askGemini<T>(request, gemini, backup ? Date.now() + GEMINI_SHARE : deadline);
    } catch (error) {
      if (!backup) throw error;
      console.error("Gemini failed, trying FastRouter:", error instanceof Error ? error.message : error);
      geminiError = error;
    }
  }
  try {
    return await askFastRouter<T>(request, backup, deadline);
  } catch (error) {
    console.error("FastRouter failed:", error instanceof Error ? error.message : error);
    // Gemini is the main service, so its message is the useful one.
    throw geminiError ?? error;
  }
}
