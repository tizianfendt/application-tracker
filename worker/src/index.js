// Cloudflare Worker: forwards the tracker's Claude requests to the Anthropic API.
// The API key lives here as a secret (ANTHROPIC_API_KEY), never in the page.
// Callers need the shared passcode (PASSCODE secret); only ALLOWED_ORIGIN may call from a browser.
// The starting details for new users (personal data) live in KV, never in the public repo.
import Anthropic from "@anthropic-ai/sdk";

// "quick" (reading a pasted ad) and "edit" (shortening a letter) run on Haiku to save cost;
// writing letters and web search stay on Opus.
const MODEL = { quick: "claude-haiku-5-5", edit: "claude-haiku-5-5", default: "claude-opus-5-5", complex: "claude-opus-5-5" };
const EFFORT = { quick: "low", edit: "medium", default: "medium", complex: "high" };
const MAX_PROMPT_CHARS = 80000;

function cors(env, origin) {
  const ok = origin && origin === env.ALLOWED_ORIGIN;
  return {
    "Access-Control-Allow-Origin": ok ? origin : env.ALLOWED_ORIGIN,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-Passcode",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function reply(body, status, headers) {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

// Constant-time compare so the passcode cannot be guessed by timing.
function same(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

const MAX_PLAYERS = 20;
async function scoreboard(kv, input) {
  const { keys } = await kv.list({ prefix: "score:" });
  const scores = new Map(keys.map(k => [k.name, k.metadata]).filter(([, m]) => m));
  const name = String(input.name || "").replace(/\s+/g, " ").trim().slice(0, 20).trim(), score = input.score;
  if (name && Number.isInteger(score) && score > 0 && score < 10000) {
    const key = "score:" + name.toLowerCase();
    // read the entry itself: the listing can lag behind by up to a minute
    const old = (await kv.getWithMetadata(key)).metadata || scores.get(key);
    if (old && old.score >= score) scores.set(key, old);
    else if (old || scores.size < MAX_PLAYERS) {
      const metadata = { name, score, at: Date.now() };
      await kv.put(key, "", { metadata }); scores.set(key, metadata);
    }
  }
  return [...scores.values()].sort((a, b) => b.score - a.score || a.at - b.at);
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const headers = cors(env, origin);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    if (request.method !== "POST") return reply({ error: { code: "method", message: "POST only." } }, 405, headers);
    if (origin !== env.ALLOWED_ORIGIN) return reply({ error: { code: "origin", message: "Not allowed from this site." } }, 403, headers);
    if (!env.PASSCODE || !same(request.headers.get("X-Passcode") || "", env.PASSCODE))
      return reply({ error: { code: "passcode", message: "Wrong passcode." } }, 401, headers);

    let input;
    try { input = await request.json(); } catch { return reply({ error: { code: "bad_request", message: "Invalid request." } }, 400, headers); }
    // Checks the passcode (done above) and hands out the starting details, if the owner stored any.
    if (input?.action === "start") {
      let profile = null;
      try { profile = (await env.DEFAULTS?.get("profile", "json")) ?? null; } catch (error) { console.error("defaults", error); }
      return reply({ ok: true, profile }, 200, { ...headers, "Cache-Control": "no-store" });
    }
    // Mini game scoreboard: best score per player name. With name and score it saves first, then lists.
    if (input?.action === "scores") {
      if (!env.DEFAULTS) return reply({ scores: [] }, 200, headers);
      try { return reply({ scores: await scoreboard(env.DEFAULTS, input) }, 200, { ...headers, "Cache-Control": "no-store" }); }
      catch (error) { console.error("scores", error); return reply({ error: { code: "scores", message: "The scoreboard is not available right now." } }, 503, headers); }
    }
    const prompt = String(input?.prompt || "");
    if (!prompt || prompt.length > MAX_PROMPT_CHARS) return reply({ error: { code: "bad_request", message: "The request is empty or too long." } }, 400, headers);
    const tools = [
      ...(input.webSearch === true ? [{ type: "web_search_20260318", name: "web_search", max_uses: 5 }] : []),
      ...(input.webFetch === true ? [{ type: "web_fetch_20260318", name: "web_fetch", max_uses: 6, max_content_tokens: 20000 }] : []),
    ];
    const tier = MODEL[input.tier] ? input.tier : "default";
    const model = MODEL[tier];

    const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
    const messages = [{ role: "user", content: prompt }];
    const params = {
      model,
      max_tokens: 16000,
      // Server-side refusal fallback exists for Opus, not for Haiku.
      ...(model.startsWith("claude-opus") ? { betas: ["server-side-fallback-2026-07-01"], fallbacks: "default" } : {}),
      output_config: { effort: EFFORT[tier] },
      ...(tools.length ? { tools } : {}),
    };

    try {
      let response = await client.beta.messages.create({ ...params, messages });
      let container = response.container?.id;
      // Web search runs server-side; a long search can pause and must be resumed.
      for (let i = 0; i < 5 && response.stop_reason === "pause_turn"; i++) {
        messages.push({ role: "assistant", content: response.content });
        response = await client.beta.messages.create({ ...params, messages, ...(container ? { container } : {}) });
        container = response.container?.id || container;
      }
      if (response.stop_reason === "refusal")
        return reply({ error: { code: "refusal", message: "Claude declined this request." } }, 422, headers);
      if (response.stop_reason === "pause_turn")
        return reply({ error: { code: "timeout", message: "The search took too long — try again or paste the text yourself." } }, 504, headers);
      const text = response.content.filter(b => b.type === "text").map(b => b.text).join("");
      return reply({ text, truncated: response.stop_reason === "max_tokens" }, 200, headers);
    } catch (error) {
      if (error instanceof Anthropic.RateLimitError)
        return reply({ error: { code: "rate_limited", message: "Claude is busy — try again in a minute." } }, 429, headers);
      if (error instanceof Anthropic.AuthenticationError)
        return reply({ error: { code: "server_key", message: "The server's API key is not working — tell the owner." } }, 502, headers);
      if (error instanceof Anthropic.BadRequestError)
        return reply({ error: { code: "bad_request", message: "Claude could not take this request: " + error.message } }, 400, headers);
      if (error instanceof Anthropic.APIError)
        return reply({ error: { code: "api", message: `Claude error ${error.status ?? ""} — try again.` } }, 502, headers);
      return reply({ error: { code: "network", message: "Could not reach Claude — try again." } }, 502, headers);
    }
  },
};
