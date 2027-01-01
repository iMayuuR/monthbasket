import { createServer } from "node:http";

/**
 * Stands in for the AI services and the price service, so that tests cost nothing and never leave this computer.
 * Keys that contain "good" work. Start it alone with `node stand-ins.mjs` to try the app by hand.
 */
export const PORT = 5599;

const AI_ANSWERS = [
  [/Answer with \{"ok": true\}/, { ok: true }],
  [/Read this grocery bill/, {
    isBill: true, store: "Reliance Smart", date: "2026-12-28", total: 2391.5,
    lines: [
      { name: "TATA SALT 1KG", packs: 2, size: "1 kg", amount: 56, listNumber: 0 },
      { name: "TOOR DAL LOOSE", packs: 1, size: "2 kg", amount: 314, listNumber: 1 },
      { name: "KOLAM RICE 25KG", packs: 1, size: "25 kg", amount: 1850, listNumber: 0 },
      { name: "VIM BAR 200G", packs: 4, size: "200 gm", amount: 88, listNumber: 0 },
      { name: "FERRERO ROCHER T3", packs: 1, size: "", amount: 83.5, listNumber: 0 },
    ],
  }],
  [/Read this shopping list/, {
    items: [
      { name: "तूरडाळ", englishName: "Toor Dal", category: "Pulses", quantity: "2 kg", number: 0, sure: true },
      { name: "साखर", englishName: "Sugar", category: "Spices", quantity: "3 kg", number: 0, sure: true },
      { name: "चहा पावडर", englishName: "Tea Powder", category: "Beverages", quantity: "500 gm", number: 0, sure: true },
      { name: "रंगीत मेणबत्त्या", englishName: "Coloured Candles", category: "Household", quantity: "1 packet", number: 0, sure: true },
      { name: "ग्लीटो", englishName: "Gleeto", category: "Other", quantity: "", number: 0, sure: false },
    ],
  }],
  [/A family asks for a shopping list/, {
    items: [
      { name: "Pav", englishName: "Pav Bread", category: "Snacks", quantity: "12 pieces", number: 0, sure: true },
      { name: "Potato", englishName: "Potato", category: "Vegetables", quantity: "1 kg", number: 0, sure: true },
      { name: "Butter", englishName: "Butter", category: "Dairy", quantity: "100 gm", number: 0, sure: true },
      { name: "Pav Bhaji Masala", englishName: "Pav Bhaji Masala", category: "Spices", quantity: "50 gm", number: 0, sure: true },
    ],
  }],
  [/Describe this household shopping item/, { name: "मेणबत्त्या", englishName: "Candles", category: "Household", quantity: "1 packet" }],
];

const SHELF = {
  "kolam rice": [["Surti Kolam Rice 5 kg", "5 kg", 365], ["India Gate Basmati Rice 1 kg", "1 kg", 210], ["Kolam Rice 1 kg", "1 kg", 74], ["Rice Flour 500 g", "500 g", 40]],
  "toor dal": [["Toor Dal 1 kg", "1 kg", 161], ["Tata Sampann Toor Dal 500 g", "500 g", 92], ["Toor Dal 1 kg Organic Gold Gift", "1 kg", 900]],
  bread: [["Britannia Bread 400 g", "1 pack (400 g)", 48], ["Modern Bread 400 g", "1 pack (400 g)", 42]],
};

const readBody = async (request) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : null;
};

/** `calls` counts requests by service, for tests that check what was looked up. */
export async function startStandIns() {
  const calls = {};
  const server = createServer(async (request, response) => {
    const send = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    const url = new URL(request.url, "http://stand-in");
    const service = url.pathname.split("/")[1];
    calls[service] = (calls[service] ?? 0) + 1;
    const key = request.headers["x-goog-api-key"] ?? request.headers["x-api-key"] ?? request.headers.authorization ?? "";

    if (service === "prices") {
      if (!key.includes("good")) return send(401, { error: "Invalid API key" });
      if (url.pathname.endsWith("/credits")) return send(200, { credits_remaining: 100 });
      const products = (SHELF[url.searchParams.get("q")] ?? []).map(([name, quantity, offer_price]) => ({ name, quantity, offer_price, mrp: offer_price * 1.1, available: true }));
      return send(200, { status: "success", data: { products } });
    }
    const body = await readBody(request);
    if (!key.includes("good") && !key.includes("platform")) {
      return send(service === "gemini" ? 400 : 401, { error: { message: "API key not valid. Please pass a valid API key." } });
    }
    const prompt = service === "gemini" ? body.contents[0].parts[0].text : body.messages[0].content[0].text;
    if (prompt.includes("FAIL")) return send(500, { error: { message: "broken" } });
    const answer = JSON.stringify(AI_ANSWERS.find(([pattern]) => pattern.test(prompt))?.[1] ?? {});
    // The newest model of each service is "retired" here, so that the next one is tried.
    if (/3\.6-flash|gpt-6-luna/.test(url.pathname + (body.model ?? ""))) return send(404, { error: { message: "model not found" } });
    send(200, service === "gemini"
      ? { candidates: [{ content: { parts: [{ text: answer }] } }] }
      : { choices: [{ message: { content: "```json\n" + answer + "\n```" } }] });
  });
  await new Promise((resolve) => server.listen(PORT, "0.0.0.0", resolve));
  // The function keeps its connections open, and the tests would wait for them.
  return { calls, close: () => { server.close(); server.closeAllConnections(); } };
}

if (process.argv[1] === import.meta.filename) {
  await startStandIns();
  console.log(`Stand-ins are listening on port ${PORT}`);
}
