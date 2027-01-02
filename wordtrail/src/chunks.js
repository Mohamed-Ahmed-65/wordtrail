// Finds the common chunks of data/chunks.js in a sentence, with their endings changed and pronouns in the middle.
(() => {
  const WT = (globalThis.WT ||= {});
  const subs = WT.subs;
  const POSSESSIVE = new Set(['my', 'your', 'his', 'her', 'its', 'our', 'their']);
  const MIDDLE = new Set(['me', 'you', 'him', 'her', 'it', 'us', 'them', 'this', 'that', 'these', 'those', 'myself', 'yourself', 'himself', 'herself', 'ourselves', 'themselves']);
  // Forms the simple endings below cannot reach.
  const IRREGULAR = {
    am: 'be', is: 'be', are: 'be', was: 'be', were: 'be', been: 'be', being: 'be', "i'm": 'be', "you're": 'be', "he's": 'be', "she's": 'be', "it's": 'be', "we're": 'be', "they're": 'be',
    has: 'have', had: 'have', did: 'do', does: 'do', done: 'do', went: 'go', gone: 'go', goes: 'go', got: 'get', gotten: 'get', made: 'make', took: 'take', taken: 'take', came: 'come',
    gave: 'give', given: 'give', found: 'find', grew: 'grow', grown: 'grow', woke: 'wake', woken: 'wake', sat: 'sit', stood: 'stand', ran: 'run', kept: 'keep', led: 'lead', broke: 'break', broken: 'break',
    brought: 'bring', held: 'hold', hung: 'hang', fell: 'fall', fallen: 'fall', stuck: 'stick', bore: 'bear', borne: 'bear', bit: 'bite', bitten: 'bite', caught: 'catch', felt: 'feel', paid: 'pay', read: 'read', dealt: 'deal', meant: 'mean'
  };

  let table = null;
  function load() {
    if (table) return table;
    const all = [];
    const byFirst = new Map();
    for (const row of String(WT.CHUNK_DATA || '').trim().split('\n')) {
      const [pattern, level, meaning, arabic] = row.split('|');
      if (!pattern || !level) continue;
      let gap = -1;
      let inflects = false;
      const words = [];
      for (const part of pattern.split(' ')) {
        if (part === '+') { gap = words.length; continue; }
        if (!words.length && part.endsWith('*')) { inflects = true; words.push(part.slice(0, -1)); } else words.push(part);
      }
      const chunk = { phrase: words.map((w) => (w === '~' ? "one's" : w)).join(' '), level, meaning, arabic, words, gap, inflects };
      all.push(chunk);
      (byFirst.get(words[0]) || byFirst.set(words[0], []).get(words[0])).push(chunk);
    }
    // The longest first, so "end up with" is taken before "end up".
    for (const list of byFirst.values()) list.sort((a, b) => b.words.length - a.words.length);
    table = { all, byFirst };
    return table;
  }

  // Followed by these, the words mean only what they say: "go on a trip", "look up at the sky".
  const THING = ['a', 'an', 'the', 'my', 'your', 'his', 'her', 'its', 'our', 'their', 'this', 'that'];
  const NOT_BEFORE = { 'go on': new Set(THING), 'come on': new Set(THING), 'look up': new Set(['at']) };

  // Every word this one could be a form of.
  function bases(word) {
    const out = [word];
    if (Object.hasOwn(IRREGULAR, word)) out.push(IRREGULAR[word]);
    const cut = (n, tail = '') => out.push(word.slice(0, -n) + tail);
    if (word.endsWith('ies')) cut(3, 'y');
    if (word.endsWith('ied')) cut(3, 'y');
    if (word.endsWith('es')) cut(2);
    if (word.endsWith('s')) cut(1);
    if (word.endsWith('ed')) { cut(2); cut(1); cut(3); }
    if (word.endsWith('ing')) { cut(3); cut(3, 'e'); cut(4); }
    return out;
  }

  // The word a token holds, and whether punctuation after it closes the phrase.
  function read(tokens) {
    return tokens.map((token) => {
      const found = token.match(new RegExp(subs.WORD, 'u'));
      return { word: found ? subs.normalize(found[0]) : '', ends: /[.!?,;:…]["'”’)\]]*$/.test(token) };
    });
  }

  function match(words, at, chunk) {
    let i = at;
    for (let k = 0; k < chunk.words.length; k++, i++) {
      if (k && words[i - 1]?.ends) return -1;
      if (k === chunk.gap && k && MIDDLE.has(words[i]?.word) && words[i]?.word !== chunk.words[k]) {
        if (words[i].ends) return -1;
        i++;
      }
      const word = words[i]?.word;
      if (!word) return -1;
      const want = chunk.words[k];
      if (want === '~') { if (!POSSESSIVE.has(word)) return -1; }
      else if (word !== want && !(k === 0 && chunk.inflects && bases(word).includes(want))) return -1;
    }
    return i - at;
  }

  // The chunks in a sentence split at spaces: [{ from, to, chunk }], never overlapping.
  function find(tokens) {
    const { byFirst } = load();
    const words = read(tokens);
    const found = [];
    for (let i = 0; i < words.length; i++) {
      if (!words[i].word) continue;
      let best = null;
      for (const first of bases(words[i].word)) {
        for (const chunk of byFirst.get(first) || []) {
          const length = match(words, i, chunk);
          if (length <= 0 || (!words[i + length - 1].ends && NOT_BEFORE[chunk.phrase]?.has(words[i + length]?.word))) continue;
          if (!best || length > best.length) best = { chunk, length };
        }
      }
      if (!best) continue;
      found.push({ from: i, to: i + best.length - 1, chunk: best.chunk });
      i += best.length - 1;
    }
    return found;
  }

  const about = (chunk) => `${chunk.phrase} · ${chunk.level} · ${chunk.meaning}`;

  // The listed chunk a saved phrase is, if it is one.
  function lookup(phrase) {
    const tokens = String(phrase).trim().split(/\s+/);
    const [hit] = find(tokens);
    return hit && hit.from === 0 && hit.to === tokens.length - 1 ? hit.chunk : null;
  }

  // A sentence as nodes, each chunk wrapped so it can be coloured. `render` turns a stretch of text into nodes.
  function group(text, render, on = true) {
    const tokens = String(text).split(' ');
    const hits = on ? find(tokens) : [];
    const out = [];
    let done = 0;
    for (const { from, to, chunk } of hits) {
      if (from > done) out.push(...render(tokens.slice(done, from).join(' ') + ' '));
      out.push(WT.el('span', { className: 'ck', 'data-level': chunk.level, title: about(chunk) }, render(tokens.slice(from, to + 1).join(' '))));
      done = to + 1;
      if (done < tokens.length) out.push(' ');
    }
    if (done < tokens.length) out.push(...render(tokens.slice(done).join(' ')));
    return out;
  }

  WT.chunks = { find, lookup, group, about, all: () => load().all };
})();
