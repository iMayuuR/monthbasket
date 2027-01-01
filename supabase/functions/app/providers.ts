import { AppError, env } from "./server.ts";

/** Each AI service a family can have a key for. All of them answer in JSON that follows a schema. */

export interface Question {
  prompt: string;
  /** In Gemini's format, with upper case type names. */
  schema: object;
  /** Photos or PDFs to read along with the prompt. */
  files?: { mimeType: string; base64: string }[];
}

/** Names of retired models answer with 404, so the next one is tried. */
const GEMINI_MODELS = ["gemini-3.6-flash", "gemini-flash-latest", "gemini-2.5-flash"];

/** Services that speak OpenAI's language. */
const CHAT: Record<string, { url: string; models: string[] }> = {
  openai: { url: "https://api.openai.com/v1", models: ["gpt-6-luna", "gpt-5.6-luna", "gpt-5-mini"] },
  openrouter: { url: "https://openrouter.ai/api/v1", models: ["google/gemini-3.6-flash", "google/gemini-2.5-flash"] },
  // The last one costs nothing, for a key without credit.
  fastrouter: {
    url: "https://api.fastrouter.ai/api/v1",
    models: ["google/gemini-2.5-flash", "google/gemma4-26b:free"],
  },
};

export const PROVIDERS = ["gemini", ...Object.keys(CHAT)];

/** Tests point these at a stand-in. */
const baseUrl = (provider: string, fallback: string) => env(`${provider.toUpperCase()}_URL`) || fallback;

const withSchema = (prompt: string, schema: object) =>
  `${prompt}\n\nAnswer only with JSON that follows this schema:\n${JSON.stringify(schema)}`;

/** Smaller models like to wrap JSON in a code block or put text around it. */
function parseJson(text: string): any {
  const block = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text;
  try {
    return JSON.parse(block);
  } catch {
    const start = block.search(/[[{]/);
    return JSON.parse(block.slice(start, Math.max(block.lastIndexOf("]"), block.lastIndexOf("}")) + 1));
  }
}

/** Standard JSON Schema with closed objects, from Gemini's format. */
function toJsonSchema(schema: any): any {
  const { type, properties, items, ...rest } = schema;
  return {
    ...rest,
    type: type.toLowerCase(),
    ...(items && { items: toJsonSchema(items) }),
    ...(properties && {
      properties: Object.fromEntries(Object.entries(properties).map(([name, value]) => [name, toJsonSchema(value)])),
      additionalProperties: false,
    }),
  };
}

/** What a failed answer means for the person. */
function failure(status: number, message: string): AppError {
  console.error("AI error:", status, message);
  if (status === 401 || status === 403 || /api.?key/i.test(message)) return new AppError("bad_key", 400);
  if (status === 402 || status === 429) return new AppError("quota", 429);
  return new AppError("ai_failed", 502);
}

async function post(url: string, headers: Record<string, string>, body: object, deadline: number) {
  const response = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(1000, deadline - Date.now())),
  });
  const data = await response.json().catch(() => null);
  return { ok: response.ok, status: response.status, data, message: String(data?.error?.message ?? data?.error ?? "") };
}

async function askGemini({ prompt, schema, files = [] }: Question, key: string, model: string, deadline: number) {
  const base = baseUrl("gemini", "https://generativelanguage.googleapis.com/v1beta");
  const answer = await post(`${base}/models/${model}:generateContent`, { "x-goog-api-key": key }, {
    contents: [{
      role: "user",
      parts: [{ text: prompt }, ...files.map((f) => ({ inline_data: { mime_type: f.mimeType, data: f.base64 } }))],
    }],
    generationConfig: { responseMimeType: "application/json", responseSchema: schema, temperature: 0.2 },
  }, deadline);
  const parts: { text?: string }[] = answer.data?.candidates?.[0]?.content?.parts ?? [];
  return { ...answer, text: parts.map((part) => part.text ?? "").join("") };
}

async function askChat(
  { prompt, schema, files = [] }: Question, provider: string, key: string, model: string, deadline: number,
) {
  const answer = toJsonSchema(schema);
  const result = await post(`${baseUrl(provider, CHAT[provider].url)}/chat/completions`, { Authorization: `Bearer ${key}` }, {
    model,
    messages: [{
      role: "user",
      content: [
        { type: "text", text: withSchema(prompt, answer) },
        ...files.map(({ mimeType, base64 }, i) => {
          const data = `data:${mimeType};base64,${base64}`;
          return mimeType === "application/pdf"
            ? { type: "file", file: { filename: `page-${i + 1}.pdf`, file_data: data } }
            : { type: "image_url", image_url: { url: data } };
        }),
      ],
    }],
    response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: answer } },
  }, deadline);
  return { ...result, text: String(result.data?.choices?.[0]?.message?.content ?? "") };
}

/** Asks one service, trying its models until one answers before `deadline`. */
export async function ask(provider: string, key: string, question: Question, deadline: number, model = ""): Promise<any> {
  const models = provider === "gemini" ? GEMINI_MODELS : CHAT[provider]?.models;
  if (!models) throw new AppError("unknown_provider");
  let problem = new AppError("ai_failed", 502);
  for (const name of model ? [model, ...models] : models) {
    if (deadline - Date.now() < 1000) break;
    try {
      const answer = provider === "gemini"
        ? await askGemini(question, key, name, deadline)
        : await askChat(question, provider, key, name, deadline);
      if (answer.ok) return parseJson(answer.text);
      problem = failure(answer.status, answer.message);
    } catch (error) {
      // No answer in time, or one that is not JSON.
      console.error(`${provider} ${name}:`, error instanceof Error ? error.message : error);
    }
    if (problem.code === "bad_key") break;
  }
  throw problem;
}
