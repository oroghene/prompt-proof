import http from 'node:http';
import fs from 'node:fs';
import Anthropic from '@anthropic-ai/sdk';
import './build.js';
import './engine.js';

const { build, clean } = globalThis.Engine;
const PORT = Number(process.env.PORT || 3000), HOST = process.env.HOST || '127.0.0.1';
const LIMIT = Number(process.env.RATE_LIMIT || 20); // Claude calls per address per 10 minutes
const PUBLIC_TEST = process.env.BLIND_TEST !== 'off'; // the blind test sends visitor text to Claude as is
const PAGE = fs.readFileSync('dist/index.html');
let client; // created on first use so the page still loads without credentials
const hits = new Map();
setInterval(() => { const t = Date.now() - 6e5; for (const [k, v] of hits) if (v.at(-1) < t) hits.delete(k); }, 6e4).unref();
const allowed = ip => { const now = Date.now(), h = (hits.get(ip) || []).filter(t => t > now - 6e5); if (h.length >= LIMIT) return false; h.push(now); hits.set(ip, h); return true; };
const json = (res, code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
const read = async req => { const chunks = []; let n = 0; for await (const c of req) { n += c.length; if (n > 600_000) throw new RangeError(); chunks.push(c); } return JSON.parse(Buffer.concat(chunks).toString('utf8')); };

function explain(e) {
  if (e instanceof Anthropic.AuthenticationError) return 'The server’s Claude API key is missing or invalid. Set ANTHROPIC_API_KEY and restart.';
  if (e instanceof Anthropic.PermissionDeniedError) return 'The server’s API key cannot use this model.';
  if (e instanceof Anthropic.RateLimitError) return 'Claude is rate limited right now. Try again in a minute.';
  if (e instanceof Anthropic.BadRequestError) return 'Claude could not accept this request. It may be too long.';
  if (e instanceof Anthropic.APIConnectionError) return 'Could not connect to Claude.';
  if (e instanceof Anthropic.APIError) return 'Claude is unavailable right now. Try again.';
  return /api.?key|auth|credential/i.test(e?.message || '') ? 'No Claude credentials found. Set ANTHROPIC_API_KEY and restart.' : 'Something went wrong. Try again.';
}

async function run(req, res) {
  // Same-origin only, so other websites cannot spend this key through a visitor's browser.
  const origin = req.headers.origin;
  if (origin && new URL(origin).host !== req.headers.host) return json(res, 403, { error: 'Cross-site requests are not allowed.' });
  if (!/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 415, { error: 'Send JSON.' });
  let body;
  try { body = await read(req); } catch (e) { return json(res, e instanceof RangeError ? 413 : 400, { error: e instanceof RangeError ? 'That prompt is too long.' : 'Bad request.' }); }
  const { kind, payload } = body || {};
  if (!['optimize', 'review', 'test'].includes(kind) || typeof payload?.prompt !== 'string' || !payload.prompt.trim()) return json(res, 400, { error: 'Bad request.' });
  if (kind === 'test' && !PUBLIC_TEST) return json(res, 403, { error: 'The blind test is turned off on this site.' });
  if (!allowed(req.socket.remoteAddress)) return json(res, 429, { error: 'Too many requests. Wait a few minutes and try again.' });

  const { system, user } = build(kind, payload);
  const line = o => res.writable && res.write(JSON.stringify(o) + '\n');
  res.writeHead(200, { 'content-type': 'application/x-ndjson', 'cache-control': 'no-store', 'x-accel-buffering': 'no' });
  try {
    client ??= new Anthropic();
    const stream = client.beta.messages.stream({
      model: 'claude-opus-5-5', max_tokens: 32000,
      betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default',
      output_config: { effort: kind === 'test' ? 'medium' : clean(payload.settings).effort },
      ...(system && { system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }] }),
      messages: [{ role: 'user', content: user }]
    });
    res.on('close', () => stream.abort());
    stream.on('text', delta => line({ delta }));
    const m = await stream.finalMessage();
    line(m.stop_reason === 'refusal' ? { error: 'Claude declined this prompt. Change what it asks and try again.' } : { done: true, truncated: m.stop_reason === 'max_tokens' });
  } catch (e) {
    if (!(e instanceof Anthropic.APIUserAbortError)) { console.error(e?.status ?? '', e?.message ?? e); line({ error: explain(e) }); }
  }
  res.end();
}

http.createServer((req, res) => {
  const path = req.url.split('?')[0];
  if (req.method === 'POST' && path === '/api/run') return run(req, res).catch(e => { console.error(e); res.headersSent ? res.end() : json(res, 400, { error: 'Bad request.' }); });
  if (req.method === 'GET' && path === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'no-referrer' }); return res.end(PAGE); }
  json(res, 404, { error: 'Not found.' });
}).listen(PORT, HOST, () => console.log(`Prompt Proof: http://${HOST}:${PORT}`));
