export class AiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export interface AiRequest {
  prompt: string;
  /** In Gemini's schema format, with upper case type names. */
  schema: object;
  /** Photos or PDFs to read along with the prompt. */
  files?: { mimeType: string; base64: string }[];
  /** The answer must come from a web search. An answer from the model's memory counts as a failure. */
  search?: boolean;
}

/** With a search, models may not be held to a schema, so the prompt has to ask for it. */
export const withSchema = (prompt: string, schema: object) =>
  `${prompt}\n\nAnswer only with JSON that follows this schema:\n${JSON.stringify(schema)}`;

/** Smaller models like to wrap JSON in a code block, and a search can put text around it. */
export function parseJson(text: string): any {
  const block = text.match(/```(?:json)?\s*([\s\S]*?)```/)?.[1] ?? text;
  try {
    return JSON.parse(block);
  } catch {
    const start = block.search(/[[{]/);
    const end = Math.max(block.lastIndexOf("]"), block.lastIndexOf("}"));
    return JSON.parse(block.slice(start, end + 1));
  }
}
