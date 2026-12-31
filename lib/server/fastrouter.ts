import "server-only";
import { AiError, AiRequest } from "./ai-error";

const URL = "https://api.fastrouter.ai/api/v1/chat/completions";

// The second one costs nothing, for a key without credit. It reads photos but not PDFs.
const MODELS = [process.env.FASTROUTER_MODEL, "google/gemini-2.5-flash", "google/gemma4-26b:free"].filter(
  (model): model is string => Boolean(model)
);

export const fastRouterKey = () => process.env.FASTROUTER_API_KEY || "";

/** Gemini writes types in upper case. FastRouter wants standard JSON Schema with closed objects. */
export function toJsonSchema(schema: any): any {
  if (Array.isArray(schema)) return schema.map(toJsonSchema);
  if (!schema || typeof schema !== "object") return schema;
  const { type, properties, items, ...rest } = schema;
  return {
    ...rest,
    type: String(type).toLowerCase(),
    ...(items && { items: toJsonSchema(items) }),
    ...(properties && {
      properties: Object.fromEntries(Object.entries(properties).map(([name, value]) => [name, toJsonSchema(value)])),
      additionalProperties: false,
    }),
  };
}

/** Smaller models like to wrap JSON in a code block. */
const parseJson = (text: string) => JSON.parse(text.replace(/^\s*```(?:json)?\s*|\s*```\s*$/g, ""));

/** Tries each model until one answers in JSON before `deadline`. */
export async function askFastRouter<T>({ prompt, schema, files = [] }: AiRequest, key: string, deadline: number): Promise<T> {
  // The answer has to be an object, so a list travels inside one.
  const isList = (schema as { type?: string }).type === "ARRAY";
  const answer = toJsonSchema(
    isList ? { type: "OBJECT", properties: { answer: schema }, required: ["answer"] } : schema
  );
  const content = [
    { type: "text", text: `${prompt}\n\nAnswer only with JSON that follows this schema:\n${JSON.stringify(answer)}` },
    ...files.map(({ mimeType, base64 }, i) => {
      const data = `data:${mimeType};base64,${base64}`;
      return mimeType === "application/pdf"
        ? { type: "file", file: { filename: `bill-${i + 1}.pdf`, file_data: data } }
        : { type: "image_url", image_url: { url: data } };
    }),
  ];

  for (const model of MODELS) {
    const timeLeft = deadline - Date.now();
    if (timeLeft < 1000) break;
    try {
      const response = await fetch(URL, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content }],
          response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: answer } },
          temperature: 0.2,
          stream: false,
        }),
        signal: AbortSignal.timeout(timeLeft),
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(`${response.status} ${data?.error?.message ?? ""}`);
      const parsed = parseJson(data.choices[0].message.content);
      return isList ? parsed.answer ?? parsed : parsed;
    } catch (error) {
      console.error(`FastRouter ${model}:`, error instanceof Error ? error.message : error);
    }
  }
  throw new AiError("AI is not available right now. Try again in a minute.", 502);
}
