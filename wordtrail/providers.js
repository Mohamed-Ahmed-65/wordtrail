// Talks to the AI provider with the user's own API key. Nothing else receives the key.

export const PROVIDERS = {
  anthropic: { label: 'Anthropic (Claude)', base: 'https://api.anthropic.com/v1', model: 'claude-haiku-5-5' },
  openai: { label: 'OpenAI', base: 'https://api.openai.com/v1', model: '' },
  gemini: { label: 'Google Gemini', base: 'https://generativelanguage.googleapis.com/v1beta', model: '' },
  openrouter: { label: 'OpenRouter', base: 'https://openrouter.ai/api/v1', model: '' },
  custom: { label: 'Other (OpenAI-compatible)', base: '', model: '' }
};

export function baseUrl(provider, customBase) {
  const base = provider === 'custom' ? (customBase || '') : PROVIDERS[provider].base;
  return base.replace(/\/+$/, '');
}

function headers(provider, key) {
  if (provider === 'anthropic') {
    return {
      'content-type': 'application/json',
      'x-api-key': key,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    };
  }
  if (provider === 'gemini') return { 'content-type': 'application/json', 'x-goog-api-key': key };
  const h = { 'content-type': 'application/json' };
  if (key) h.authorization = 'Bearer ' + key; // local servers often need no key
  return h;
}

// Some OpenAI-compatible servers stream the answer even when asked not to: put the pieces together.
function fromStream(raw) {
  let text = '';
  for (const line of raw.split('\n')) {
    if (!line.startsWith('data:')) continue;
    try {
      const chunk = JSON.parse(line.slice(5));
      text += chunk.choices?.[0]?.delta?.content || chunk.choices?.[0]?.message?.content || chunk.delta?.text || '';
    } catch {
      // "[DONE]" and keep-alives are not JSON
    }
  }
  return text ? { choices: [{ message: { content: text } }], content: [{ type: 'text', text }] } : null;
}

function parse(raw) {
  try { return JSON.parse(raw); } catch { return fromStream(raw); }
}

// Says what actually came back, so a wrong address can be told from a broken server. Never shows the key.
function unreadable(url, status, raw, key) {
  const { host, pathname } = new URL(url);
  const start = (key ? raw.replaceAll(key, '…') : raw).replace(/\s+/g, ' ').trim();
  if (!start) return `${host}${pathname} sent an empty answer (${status}). Check the server address.`;
  if (start.startsWith('<')) return `${host}${pathname} answered with a web page, not the AI service. Check the server address; it usually ends in /v1.`;
  return `The provider sent an unreadable answer (${status}): ${start.slice(0, 160)}`;
}

async function request(url, options, key) {
  let res;
  try {
    res = await fetch(url, { ...options, signal: AbortSignal.timeout(60000) });
  } catch (e) {
    throw new Error(e.name === 'TimeoutError' ? 'The AI provider took too long. Try again.' : 'Could not reach the AI provider.');
  }
  const raw = await res.text().catch(() => '');
  const body = parse(raw);
  if (!res.ok) {
    const detail = body?.error?.message || body?.[0]?.error?.message || res.statusText;
    throw new Error(`Provider error ${res.status}: ${detail}`);
  }
  if (!body) throw new Error(unreadable(url, res.status, raw, key));
  if (body.error) throw new Error(`Provider error: ${body.error.message || body.error}`);
  return body;
}

export async function ask({ provider, key, model, customBase }, system, user) {
  const base = baseUrl(provider, customBase);
  let url, payload, read;
  if (provider === 'anthropic') {
    url = `${base}/messages`;
    payload = { model, max_tokens: 4096, system, messages: [{ role: 'user', content: user }] };
    read = (b) => (b.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('');
  } else if (provider === 'gemini') {
    url = `${base}/models/${encodeURIComponent(model)}:generateContent`;
    payload = { systemInstruction: { parts: [{ text: system }] }, contents: [{ role: 'user', parts: [{ text: user }] }] };
    read = (b) => (b.candidates?.[0]?.content?.parts || []).filter((p) => !p.thought).map((p) => p.text || '').join('');
  } else {
    url = `${base}/chat/completions`;
    payload = { model, stream: false, messages: [{ role: 'system', content: system }, { role: 'user', content: user }] };
    read = (b) => {
      const content = b.choices?.[0]?.message?.content;
      return Array.isArray(content) ? content.map((part) => part.text || '').join('') : String(content || '');
    };
  }
  const body = await request(url, { method: 'POST', headers: headers(provider, key), body: JSON.stringify(payload) }, key);
  const text = read(body).trim();
  if (!text) throw new Error('The model returned no text. Try again or pick another model.');
  return text;
}

export async function listModels({ provider, key, customBase }) {
  const base = baseUrl(provider, customBase);
  const query = provider === 'anthropic' ? '?limit=1000' : provider === 'gemini' ? '?pageSize=1000' : '';
  const body = await request(`${base}/models${query}`, { headers: headers(provider, key) }, key);
  if (provider === 'gemini') {
    return (body.models || [])
      .filter((m) => m.supportedGenerationMethods?.includes('generateContent'))
      .map((m) => m.name.replace(/^models\//, ''));
  }
  return (body.data || []).map((m) => m.id);
}
