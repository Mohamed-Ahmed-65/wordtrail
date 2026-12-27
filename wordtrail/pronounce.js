// Recordings of people saying single words: the sound files listed on Wiktionary, kept on Wikimedia Commons.
// Each word is asked for once, then played from this browser.

const API = 'https://en.wiktionary.org/w/api.php';
const FILES = 'https://upload.wikimedia.org/';
const KEPT = 400;

export const isWord = (word) => /^\p{L}[\p{L}'’-]{0,39}$/u.test(word);
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The best recording of `word` among a page's files: American first, then other native accents,
// then Lingua Libre speakers. A file for another word on the same page never counts.
export function pickRecording(files, word) {
  const end = `${escape(word)}(?:[ -]\\(?(?:noun|verb|adj|adjective|adverb)\\)?)?\\.(?:ogg|oga|opus|mp3|wav)$`;
  const ranks = [`^file:en[- ]us[- ]${end}`, `^file:en[- ](?:uk|gb|ca|au)[- ]${end}`, `^file:ll-q1860 \\(eng\\)-.+-${end}`]
    .map((pattern) => new RegExp(pattern, 'iu'));
  for (const rank of ranks) {
    const found = files.find((file) => rank.test(file.title) && file.url?.startsWith(FILES) && file.size < 600000);
    if (found) return found.url;
  }
  return '';
}

async function find(word) {
  const query = new URLSearchParams({
    action: 'query', format: 'json', formatversion: '2', origin: '*',
    titles: word, generator: 'images', gimlimit: 'max', prop: 'imageinfo', iiprop: 'url|size'
  });
  const response = await fetch(`${API}?${query}`);
  if (!response.ok) throw new Error(`Wiktionary answered ${response.status}`);
  const pages = (await response.json()).query?.pages || [];
  return pickRecording(pages.map((page) => ({ title: page.title, ...page.imageinfo?.[0] })), word);
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`Recording answered ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const type = url.endsWith('.mp3') ? 'mpeg' : url.endsWith('.wav') ? 'wav' : 'ogg';
  return `data:audio/${type};base64,${btoa(binary)}`;
}

// { audio } as a data URL, or { audio: '' } for a word nobody has recorded. A network failure is not remembered.
export async function pronounce(word) {
  const id = String(word || '').replace(/’/g, "'").toLowerCase();
  if (!isWord(id)) return { audio: '' };
  const key = `say:${id}`;
  const kept = (await chrome.storage.local.get(key))[key];
  if (kept !== undefined) return { audio: kept };
  const url = await find(id);
  const audio = url ? await download(url) : '';
  const list = [...((await chrome.storage.local.get('said')).said || []).filter((w) => w !== id), id];
  const old = list.splice(0, Math.max(0, list.length - KEPT));
  await chrome.storage.local.set({ [key]: audio, said: list });
  if (old.length) await chrome.storage.local.remove(old.map((w) => `say:${w}`));
  return { audio };
}
