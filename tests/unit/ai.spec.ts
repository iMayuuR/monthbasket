import { test, expect } from '@playwright/test';

// The real package refuses to load outside a Next.js server.
require.cache[require.resolve('server-only')] = { exports: {} } as NodeModule;

const LIST = { type: 'ARRAY', items: { type: 'OBJECT', properties: { name: { type: 'STRING' } }, required: ['name'] } };
const PHOTO = [{ mimeType: 'image/jpeg', base64: 'AAAA' }];

const gemini = (text: string) => Response.json({ candidates: [{ content: { parts: [{ text }] } }] });
const fastRouter = (content: string) => Response.json({ choices: [{ message: { content } }] });

/** Runs one request with every call to the outside answered by `reply`. */
async function ask(env: Record<string, string>, reply: (url: string, body: any) => Response, extra = {}) {
  const { generateJson } = require('@/lib/server/ai') as typeof import('@/lib/server/ai');
  const saved = { fetch: globalThis.fetch, env: { ...process.env } };
  const calls: { url: string; body: any }[] = [];
  delete process.env.NEXT_PUBLIC_GEMINI_API_KEY;
  Object.assign(process.env, { GEMINI_API_KEY: '', FASTROUTER_API_KEY: '' }, env);
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(String(init.body));
    calls.push({ url, body });
    return reply(url, body);
  }) as typeof fetch;
  try {
    const answer = await generateJson<any>({ prompt: 'List', schema: LIST, files: PHOTO, ...extra }).catch((error) => error);
    return { answer, calls };
  } finally {
    globalThis.fetch = saved.fetch;
    process.env = saved.env;
  }
}

const isGemini = (url: string) => url.includes('googleapis.com');
const BOTH = { GEMINI_API_KEY: 'g', FASTROUTER_API_KEY: 'f' };

test('FastRouter is not used while Gemini works', async () => {
  const { answer, calls } = await ask(BOTH, () => gemini('[{"name":"Rice"}]'));
  expect(answer).toEqual([{ name: 'Rice' }]);
  expect(calls.every(({ url }) => isGemini(url))).toBe(true);
});

test('FastRouter answers when Gemini is out of quota', async () => {
  const { answer, calls } = await ask(BOTH, (url) =>
    isGemini(url) ? Response.json({ error: { message: 'quota' } }, { status: 429 }) : fastRouter('```json\n{"answer":[{"name":"Rice"}]}\n```')
  );
  expect(answer).toEqual([{ name: 'Rice' }]);
  const { messages, response_format } = calls.at(-1)!.body;
  expect(messages[0].content[1]).toEqual({ type: 'image_url', image_url: { url: 'data:image/jpeg;base64,AAAA' } });
  expect(response_format.json_schema.schema).toMatchObject({
    type: 'object', additionalProperties: false,
    properties: { answer: { type: 'array', items: { type: 'object', additionalProperties: false } } },
  });
});

test('a FastRouter key without credit still gets the free model', async () => {
  const { answer, calls } = await ask({ FASTROUTER_API_KEY: 'f' }, (_url, body) =>
    body.model.endsWith(':free') ? fastRouter('{"answer":[]}') : Response.json({ error: { message: 'no credit' } }, { status: 402 })
  );
  expect(answer).toEqual([]);
  expect(calls).toHaveLength(2);
});

test("when both fail, Gemini's message is shown", async () => {
  const { answer } = await ask(BOTH, () => Response.json({ error: { message: 'no' } }, { status: 429 }));
  expect(answer.message).toContain('limit is used up');
});

test('a price search accepts only answers that came from the web', async () => {
  const text = 'Here it is:\n[{"name":"Rice"}]';
  const grounded = { candidates: [{ content: { parts: [{ text }] }, groundingMetadata: { groundingChunks: [{ web: { uri: 'x' } }] } }] };
  const live = await ask(BOTH, () => Response.json(grounded), { search: true });
  expect(live.answer).toEqual([{ name: 'Rice' }]);
  expect(live.calls[0].body.tools).toEqual([{ google_search: {} }]);
  expect(live.calls[0].body.generationConfig.responseSchema).toBeUndefined();

  // Gemini answers from memory, so FastRouter searches instead.
  const backup = await ask(BOTH, (url) =>
    isGemini(url)
      ? gemini(text)
      : Response.json({ choices: [{ message: { content: '{"answer":[{"name":"Dal"}]}' } }], usage: { server_tool_use: { web_search_requests: 2 } } }),
    { search: true });
  expect(backup.answer).toEqual([{ name: 'Dal' }]);
  expect(backup.calls.at(-1)!.body.tools).toEqual([{ type: 'fastrouter:web_search' }]);

  const memory = await ask(BOTH, (url) => (isGemini(url) ? gemini(text) : fastRouter('{"answer":[]}')), { search: true });
  expect(memory.answer.message).toContain('could not look up prices');
});
