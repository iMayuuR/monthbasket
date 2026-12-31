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
}
