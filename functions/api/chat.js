const MAX_BODY_BYTES = 256_000;
const MAX_MESSAGES = 30;
const DEFAULT_MODEL = 'openrouter/free';
const OPENROUTER_URL = 'https://openrouter.ai/api/v1/chat/completions';

function jsonError(status, message) {
  return new Response(JSON.stringify({ error: { message } }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}

async function matchesToken(provided, expected) {
  const encoder = new TextEncoder();
  const [left, right] = await Promise.all([
    crypto.subtle.digest('SHA-256', encoder.encode(provided)),
    crypto.subtle.digest('SHA-256', encoder.encode(expected))
  ]);
  const a = new Uint8Array(left);
  const b = new Uint8Array(right);
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
  return difference === 0;
}

async function readLimitedBody(request) {
  const declaredSize = Number(request.headers.get('Content-Length'));
  if (declaredSize > MAX_BODY_BYTES) throw new Error('too large');
  if (!request.body) throw new Error('empty body');
  const reader = request.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BODY_BYTES) throw new Error('too large');
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

export async function onRequest({ request, env }) {
  if (request.method !== 'POST') return jsonError(405, '只接受 POST 請求。');
  const origin = request.headers.get('Origin');
  if (origin && origin !== new URL(request.url).origin) return jsonError(403, '不接受跨網站請求。');
  if (!env.OPENROUTER_API_KEY || !env.CHAT_ACCESS_TOKEN || env.CHAT_ACCESS_TOKEN.length < 32) {
    return jsonError(503, '網站尚未完成私密變數設定。');
  }
  const authorization = request.headers.get('Authorization') || '';
  const suppliedToken = authorization.startsWith('Bearer ') ? authorization.slice(7) : '';
  if (!suppliedToken || !(await matchesToken(suppliedToken, env.CHAT_ACCESS_TOKEN))) {
    return jsonError(401, '網站存取密碼不正確。');
  }
  if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
    return jsonError(415, '請使用 JSON 格式。');
  }

  let body;
  try { body = await readLimitedBody(request); }
  catch { return jsonError(400, '請求內容無效或過大。'); }
  const messages = body?.messages;
  if (!Array.isArray(messages) || !messages.length || messages.length > MAX_MESSAGES ||
      messages.at(-1)?.role !== 'user' ||
      messages.some(message => !message || !['user', 'assistant'].includes(message.role) ||
        typeof message.content !== 'string' || !message.content.trim() || message.content.length > 40_000)) {
    return jsonError(400, '對話內容格式不正確。');
  }

  let upstream;
  try {
    upstream = await fetch(OPENROUTER_URL, {
      method: 'POST',
      signal: request.signal,
      headers: {
        'Authorization': `Bearer ${env.OPENROUTER_API_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ model: env.OPENROUTER_MODEL || DEFAULT_MODEL, messages, stream: true })
    });
  } catch { return jsonError(502, '目前無法連線到 AI 服務。'); }

  if (!upstream.ok || !upstream.body) {
    return jsonError(502, `AI 服務暫時無法回覆（HTTP ${upstream.status}）。`);
  }
  return new Response(upstream.body, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff'
    }
  });
}
