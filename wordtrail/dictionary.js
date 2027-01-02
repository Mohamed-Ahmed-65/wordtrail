// A word explained without AI, from Wiktionary through two free services that need no key:
// freedictionaryapi.com, and dictionaryapi.dev when that one has nothing. Each word is asked for once
// and then kept in this browser. The data is CC BY-SA 4.0 and always shown with its source.
import './data/definitions.js';

const FIRST = 'https://freedictionaryapi.com/api/v1/entries/en/';
const SECOND = 'https://api.dictionaryapi.dev/api/v2/entries/en/';
const KEPT = 600;

// A word or a short phrase, never a whole sentence or an address.
export const askable = (text) => typeof text === 'string' && text.length <= 60
  && /^\p{L}[\p{L}'’-]*(?: \p{L}[\p{L}'’-]*){0,5}$/u.test(text);

// Senses a learner watching videos will not meet.
const OLD = ['obsolete', 'archaic', 'dated', 'historical', 'rare', 'dialectal', 'nonstandard'];
const text = (value, length = 300) => (typeof value === 'string' ? value.slice(0, length) : '');
// Wiktionary opens many definitions with its own grammar notes in brackets.
const plain = (definition) => text(definition).replace(/^(\([^)]*\)\s*)+/, '');
const list = (value) => (Array.isArray(value) ? value : []);
const few = (values, n) => [...new Set(values.filter((v) => typeof v === 'string' && v && v.length <= 40))].slice(0, n);

// past, past participle, -ing, plural, third person, comparative: one of each, never the word itself.
function formsOf(forms) {
  const wanted = {
    third: (t) => t.includes('third-person') && t.includes('present'),
    past: (t) => t.includes('past') && !t.includes('participle') && !t.includes('first-person'),
    participle: (t) => t.includes('participle') && t.includes('past'),
    ing: (t) => t.includes('participle') && t.includes('present'),
    plural: (t) => t.length === 1 && t[0] === 'plural',
    more: (t) => t.length === 1 && t[0] === 'comparative',
    most: (t) => t.length === 1 && t[0] === 'superlative'
  };
  const out = {};
  for (const form of list(forms)) {
    const tags = list(form?.tags);
    if (!form?.word || tags.some((t) => OLD.includes(t) || t === 'table-tags' || t === 'inflection-template')) continue;
    for (const [name, fits] of Object.entries(wanted)) if (!out[name] && fits(tags)) out[name] = text(form.word, 40);
  }
  return out;
}

// The word another one is a form of: "went" is the past of "go".
function baseOf(senses) {
  for (const sense of senses) {
    const found = /^(?:simple past|past participle|past tense|plural|third-person singular|present participle|comparative form|superlative form|comparative|superlative)[^.;:]*? of ([\p{L}'’-]+)/iu.exec(plain(sense.definition));
    if (found) return found[1].toLowerCase();
  }
  return '';
}
const isForm = (sense) => list(sense?.tags).includes('form of') || Boolean(baseOf([sense]));

function senseOf(sense) {
  return {
    definition: plain(sense.definition),
    example: text(list(sense.examples)[0] ?? sense.example, 200),
    synonyms: few(list(sense.synonyms), 4),
    antonyms: few(list(sense.antonyms), 3),
    arabic: few(list(sense.translations).filter((t) => t?.language?.code === 'ar').map((t) => t.word), 3)
  };
}

// Both services, made one shape: { ipa, entries: [{ pos, forms, senses }], base }.
export function tidy(raw) {
  const second = Array.isArray(raw);
  const found = second
    ? raw.flatMap((r) => list(r.meanings).map((m) => ({ partOfSpeech: m.partOfSpeech, senses: list(m.definitions), synonyms: m.synonyms, antonyms: m.antonyms })))
    : list(raw?.entries);
  const said = second
    ? raw.flatMap((r) => [r.phonetic, ...list(r.phonetics).map((p) => p.text)])
    : found.flatMap((e) => list(e.pronunciations).filter((p) => p.type === 'ipa' && (!list(p.tags).length || list(p.tags).some((t) => /US|American/i.test(t)))).map((p) => p.text))
      .concat(found.flatMap((e) => list(e.pronunciations).filter((p) => p.type === 'ipa').map((p) => p.text)));
  const entries = [];
  let base = '';
  for (const entry of found) {
    const current = list(entry.senses).filter((s) => s?.definition && !list(s.tags).some((t) => OLD.includes(t)) && !/^\((?:obsolete|archaic|dated|historical|rare)\b/i.test(s.definition));
    base ||= baseOf(current);
    const own = current.filter((s) => !isForm(s));
    if (!own.length) continue;
    const pos = text(entry.partOfSpeech, 30).toLowerCase();
    const senses = own.slice(0, 3).map(senseOf);
    senses[0].synonyms = few([...senses[0].synonyms, ...list(entry.synonyms)], 4);
    senses[0].antonyms = few([...senses[0].antonyms, ...list(entry.antonyms)], 3);
    const old = entries.find((e) => e.pos === pos);
    if (!old) entries.push({ pos, forms: formsOf(entry.forms), senses });
  }
  return { ipa: text(said.find(Boolean), 60), entries: entries.slice(0, 3), base };
}

async function ask(url) {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(9000) });
    if (response.status === 404) return null; // it does not know the word
    if (!response.ok) throw new Error(`Dictionary answered ${response.status}`);
    return tidy(await response.json());
  } catch (e) {
    return { failed: e.message };
  }
}

async function fromNet(word) {
  const path = encodeURIComponent(word);
  const first = await ask(`${FIRST}${path}?translations=true`);
  if (first?.entries?.length || first?.base) return first;
  const second = await ask(SECOND + path);
  if (second?.entries?.length || second?.base) return second;
  // Nothing from either. A network failure is not remembered; "no such word" is.
  if (first?.failed && second?.failed) throw new Error('The dictionary could not be reached. Check your connection and try again.');
  return { ipa: '', entries: [], base: '' };
}

let queue = Promise.resolve(); // the list of kept words is written one at a time
async function kept(word) {
  const key = `dict:${word}`;
  const hit = (await chrome.storage.local.get(key))[key];
  if (hit) return hit;
  const found = await fromNet(word);
  queue = queue.then(async () => {
    const all = [...((await chrome.storage.local.get('looked')).looked || []).filter((w) => w !== word), word];
    const old = all.splice(0, Math.max(0, all.length - KEPT));
    await chrome.storage.local.set({ [key]: found, looked: all });
    if (old.length) await chrome.storage.local.remove(old.map((w) => `dict:${w}`));
  }).catch((e) => console.warn('WordTrail dictionary', e));
  await queue;
  return found;
}

// What we can say about a word without asking anyone: the easy-English meaning that ships with the extension.
const easy = (word) => (Object.hasOwn(globalThis.WT.DEFINITIONS, word) ? globalThis.WT.DEFINITIONS[word] : '');

// `online` off gives only what ships with the extension.
export async function lookup(input, { online = true } = {}) {
  const word = String(input || '').replace(/’/g, "'").trim().toLowerCase();
  const none = { word, easy: easy(word), ipa: '', entries: [], base: '', of: '' };
  if (!online || !askable(word)) return none;
  const found = await kept(word);
  // A form with nothing of its own ("went") is explained by the word it comes from.
  if (!found.entries.length && found.base && found.base !== word && askable(found.base)) {
    const root = await kept(found.base);
    return { word, easy: easy(found.base), ipa: found.ipa, entries: root.entries, base: '', of: found.base };
  }
  return { ...none, ...found };
}
