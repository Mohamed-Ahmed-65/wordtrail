// Finds the verb phrases of four tenses in a line of speech. No page access: testable on its own.
// These are word patterns, not grammar understanding: when in doubt they say nothing. With an AI key the
// phrases come from the model instead, and only locate() and fromPhrase() are used.
(() => {
  const WT = (globalThis.WT ||= {});
  const TENSES = ['presentSimple', 'presentContinuous', 'presentPerfect', 'pastSimple'];

  // base past participle; alternatives are separated by "/"
  const IRREGULAR = ('arise arose arisen|awake awoke awoken|be was/were been|bear bore born/borne|beat beat beaten|become became become|begin began begun|' +
    'bend bent bent|bet bet bet|bind bound bound|bite bit bitten|bleed bled bled|blow blew blown|break broke broken|breed bred bred|bring brought brought|' +
    'build built built|burst burst burst|buy bought bought|catch caught caught|choose chose chosen|cling clung clung|come came come|cost cost cost|' +
    'creep crept crept|cut cut cut|deal dealt dealt|dig dug dug|do did done|draw drew drawn|drink drank drunk|drive drove driven|eat ate eaten|fall fell fallen|' +
    'feed fed fed|feel felt felt|fight fought fought|find found found|flee fled fled|fling flung flung|fly flew flown|forbid forbade forbidden|forget forgot forgotten|' +
    'forgive forgave forgiven|freeze froze frozen|get got got/gotten|give gave given|go went gone|grind ground ground|grow grew grown|hang hung hung|' +
    'have had had|hear heard heard|hide hid hidden|hit hit hit|hold held held|hurt hurt hurt|keep kept kept|kneel knelt knelt|know knew known|lay laid laid|' +
    'lead led led|leave left left|lend lent lent|let let let|lie lay lain|light lit lit|lose lost lost|make made made|mean meant meant|meet met met|' +
    'mistake mistook mistaken|overcome overcame overcome|overhear overheard overheard|pay paid paid|put put put|quit quit quit|read read read|' +
    'rebuild rebuilt rebuilt|ride rode ridden|ring rang rung|rise rose risen|run ran run|say said said|see saw seen|seek sought sought|sell sold sold|' +
    'send sent sent|set set set|shake shook shaken|shed shed shed|shine shone shone|shoot shot shot|shrink shrank shrunk|shut shut shut|sing sang sung|' +
    'sink sank sunk|sit sat sat|sleep slept slept|slide slid slid|speak spoke spoken|spend spent spent|spin spun spun|spit spat spat|split split split|' +
    'spread spread spread|spring sprang sprung|stand stood stood|steal stole stolen|stick stuck stuck|sting stung stung|stink stank stunk|strike struck struck|' +
    'strive strove striven|swear swore sworn|sweep swept swept|swim swam swum|swing swung swung|take took taken|teach taught taught|tear tore torn|' +
    'tell told told|think thought thought|throw threw thrown|undertake undertook undertaken|understand understood understood|upset upset upset|' +
    'wake woke woken|wear wore worn|weave wove woven|weep wept wept|win won won|wind wound wound|withdraw withdrew withdrawn|write wrote written')
    .split('|').map((row) => row.split(' ').map((part) => part.split('/')));
  const irregular = new Map(IRREGULAR.map(([[base], past, pp]) => [base, { past, pp }]));

  const set = (words) => new Set(words.split(' '));
  const PRONOUNS = set('i you he she it we they');
  const SINGULAR = set('he she it everyone everybody someone somebody nobody everything something nothing');
  const PLURAL = set('i you we they people');
  const EITHER = set('that this who which what there');
  const DETERMINERS = set('the a an my your his her its our their this that these those some');
  const ADVERBS = set('not never ever just already always really also still actually only even usually often sometimes finally probably definitely recently so totally literally basically generally currently now all both');
  const MODALS = set('can could should would might must may shall will');
  const BE_PRESENT = set("am is are 'm 're");
  // -ing words that only describe: "it's interesting" is not the continuous.
  const ADJECTIVES = set('interesting amazing boring exciting surprising confusing annoying tiring relaxing frustrating disappointing embarrassing fascinating inspiring terrifying shocking overwhelming entertaining rewarding challenging charming outstanding promising willing');
  // Past forms that are also everyday nouns or adjectives, so they need a subject in front.
  const DOUBTFUL = set('saw left felt found rose lay lit shot spoke wound ground bit led rang');
  const PAST_TIME = /\b(yesterday|ago|last (night|week|month|year|time|summer|winter|weekend|monday|tuesday|wednesday|thursday|friday|saturday|sunday)|in (19|20)\d\d)\b/i;

  // ---- forms ----

  const doubles = (base) => /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(base) || /^(begin|prefer|admit|regret|occur|refer|commit|control|permit|submit)$/.test(base);
  const third = (base) => ({ be: 'is', have: 'has', do: 'does' }[base]
    || (/(s|x|z|ch|sh|o)$/.test(base) ? `${base}es` : /[^aeiou]y$/.test(base) ? `${base.slice(0, -1)}ies` : `${base}s`));
  const regular = (base) => (base.endsWith('e') ? `${base}d` : /[^aeiou]y$/.test(base) ? `${base.slice(0, -1)}ied`
    : doubles(base) ? `${base}${base.at(-1)}ed` : `${base}ed`);
  const past = (base) => irregular.get(base)?.past[0] || regular(base);
  const participle = (base) => irregular.get(base)?.pp[0] || regular(base);
  const ing = (base) => (base === 'be' ? 'being' : base.endsWith('ie') ? `${base.slice(0, -2)}ying`
    : /[^eoy]e$/.test(base) ? `${base.slice(0, -1)}ing` : doubles(base) ? `${base}${base.at(-1)}ing` : `${base}ing`);

  // Every surface form of every verb, and the verb it comes from. Built on first use.
  let table = null;
  function forms() {
    if (table) return table;
    table = { base: new Set(), third: new Map(), past: new Map(), pp: new Map(), ing: new Map() };
    const add = (map, surface, base) => { if (!map.has(surface)) map.set(surface, base); };
    for (const base of new Set([...irregular.keys(), ...String(WT.VERBS || '').split(' ')])) {
      if (!base || MODALS.has(base)) continue;
      table.base.add(base);
      add(table.third, third(base), base);
      add(table.ing, ing(base), base);
      const odd = irregular.get(base);
      for (const form of odd ? odd.past : [regular(base)]) add(table.past, form, base);
      for (const form of odd ? odd.pp : [regular(base)]) add(table.pp, form, base);
    }
    return table;
  }

  // ---- words ----

  const SHORT = { "'m": "'m", "'re": "'re", "'ve": "'ve", "'ll": "'ll", "'d": "'d", "'s": "'s" };
  const JOINED = { gonna: ['going', 'to'], wanna: ['want', 'to'], gotta: ['got', 'to'], "let's": ['let', 'us'], "can't": ['can', 'not'], "won't": ['will', 'not'] };

  // A line as single words ("I've" is two), each remembering the token it came from.
  function split(text) {
    const out = [];
    String(text).split(' ').forEach((token, at) => {
      const clean = token.toLowerCase().replace(/’/g, "'").replace(/^[^a-z]+|[^a-z']+$/g, '');
      const written = token.replace(/^[^\p{L}]+|[^\p{L}'’]+$/gu, '');
      let parts = [[clean, written]];
      const short = clean.match(/^([a-z]+)('m|'re|'ve|'ll|'d|'s)$/);
      if (Object.hasOwn(JOINED, clean)) parts = JOINED[clean].map((w) => [w, written]);
      else if (short) parts = [[short[1], written.slice(0, short[1].length)], [SHORT[short[2]], written.slice(short[1].length)]];
      else if (/^[a-z]+n't$/.test(clean)) parts = [[clean.slice(0, -3), written.slice(0, -3)], ['not', written.slice(-3)]];
      for (const [word, surface] of parts) if (word) out.push({ word, surface, at, end: false });
      if (/[.!?,;:…]["'”’)\]]*$/.test(token) && out.length) out[out.length - 1].end = true;
    });
    return out;
  }

  // ---- finding ----

  const CONTRACTED = { "'ve": 'have', "'m": 'am', "'re": 'are' };
  function role(word, tense, main) {
    if (ADVERBS.has(word)) return word === 'not' ? 'not' : 'adverb';
    if (!main) return 'aux';
    if (tense === 'presentPerfect') return 'pp';
    if (tense === 'presentContinuous') return 'ing';
    if (tense === 'pastSimple') return forms().base.has(word) && !forms().past.has(word) ? 'base' : 'past';
    return forms().third.has(word) && !forms().base.has(word) ? 'third' : 'base';
  }

  // The phrase is made of the words at these places in `words`; the last one is the main verb.
  function match(words, places, tense, base, subject) {
    const main = places[places.length - 1];
    const parts = [];
    for (let i = places[0]; i <= main; i++) {
      const word = words[i].word;
      if (places.includes(i) || ADVERBS.has(word)) parts.push({ text: words[i].surface, word, role: role(word, tense, i === main) });
    }
    return {
      tense, base, subject,
      tokens: [...new Set(places.map((i) => words[i].at))],
      verb: parts.map((p) => p.text).join(' '),
      parts: parts.map(({ text, role: r }) => ({ text, role: r }))
    };
  }

  function find(text) {
    const words = split(text);
    const f = forms();
    const found = [];
    const used = new Set();
    const pastTime = PAST_TIME.test(text);
    const at = (i) => words[i]?.word || '';

    // The next word of the same clause, past adverbs.
    const next = (i) => {
      if (i < 0 || words[i]?.end) return -1;
      let j = i + 1;
      while (j < words.length && !words[j].end && (ADVERBS.has(at(j)) || (/^(kind|sort)$/.test(at(j)) && at(j + 1) === 'of'))) j += /^(kind|sort)$/.test(at(j)) ? 2 : 1;
      return j < words.length ? j : -1;
    };
    // The word before, past adverbs, in the same clause.
    const previous = (i) => {
      let j = i - 1;
      while (j >= 0 && !words[j].end && ADVERBS.has(at(j))) j--;
      return j >= 0 && !words[j].end ? j : -1;
    };
    const verbish = (w) => f.base.has(w) || f.ing.has(w) || f.pp.has(w) || w === 'been';
    // After a helper, a question puts the subject first: "have you seen", "is the bus coming".
    const afterSubject = (i) => {
      const j = next(i);
      if (j < 0) return j;
      if ((PRONOUNS.has(at(j)) || at(j) === 'there') && verbish(at(next(j)))) return next(j);
      if (DETERMINERS.has(at(j))) {
        const k = next(next(j));
        if (k >= 0 && verbish(at(k))) return k;
      }
      return j;
    };
    const eat = (...places) => places.forEach((i) => used.add(i));
    const add = (places, tense, base, subject) => {
      eat(...places);
      found.push(match(words, places, tense, base, subject));
    };
    const subjectOf = (i) => {
      const before = previous(i);
      if (before >= 0) return at(before);
      return '';
    };

    words.forEach((entry, i) => {
      if (used.has(i)) return;
      const x = entry.word;
      const j = afterSubject(i);
      const y = at(j);
      const k = j >= 0 ? next(j) : -1;
      // In a question the subject sits between the helper and the verb.
      const subject = j > i + 1 && PRONOUNS.has(at(i + 1)) ? at(i + 1) : subjectOf(i);

      if (MODALS.has(x) || x === "'ll") { if (f.base.has(y)) eat(j); return; }
      if (x === 'to') { if (f.base.has(y)) eat(j); return; }

      const contraction = x === "'s";
      if (x === 'have' || x === 'has' || x === "'ve" || (contraction && /^(been|got|gone)$/.test(y))) {
        if (y === 'been' && f.ing.has(at(k))) return eat(j, k); // present perfect continuous
        if (y === 'got') { eat(j); if (at(k) === 'to') eat(k, next(k)); return; } // "have got" is about now
        if (y === 'to') { eat(j); eat(next(j)); return add([i], 'presentSimple', 'have', subject); }
        if (y === 'been' || (f.pp.has(y) && y !== 'had')) return add([i, j], 'presentPerfect', y === 'been' ? 'be' : f.pp.get(y), subject);
        if (y === 'had') return add([i, j], 'presentPerfect', 'have', subject);
        if ((x === 'have' || x === 'has') && (PRONOUNS.has(subjectOf(i)) || DETERMINERS.has(y))) return add([i], 'presentSimple', 'have', subject);
        return;
      }
      if (x === 'had' || x === "'d") {
        if (x === 'had' && y === 'to') { eat(next(j)); return add([i], 'pastSimple', 'have', subject); }
        if (y === 'been' || f.pp.has(y)) return eat(j); // past perfect
        if (x === "'d") { if (f.base.has(y)) eat(j); return; } // would
        if (PRONOUNS.has(subject)) add([i], 'pastSimple', 'have', subject);
        return;
      }
      if (BE_PRESENT.has(x) || contraction) {
        if (contraction && !PRONOUNS.has(subjectOf(i)) && !EITHER.has(subjectOf(i)) && !f.ing.has(y)) return; // "Sam's car"
        if (y === 'going' && at(k) === 'to' && f.base.has(at(next(k)))) return eat(j, k, next(k)); // going to
        if (f.ing.has(y) && !ADJECTIVES.has(y)) return add([i, j], 'presentContinuous', f.ing.get(y), subject);
        if (f.pp.has(y)) eat(j); // passive or a description: "the door is closed"
        return;
      }
      if (x === 'was' || x === 'were') { if (f.ing.has(y) || f.pp.has(y)) eat(j); return; }
      if (x === 'be' || x === 'been' || x === 'being' || x === 'get' || x === 'gets' || x === 'getting') {
        if (f.pp.has(y) || f.ing.has(y)) eat(j);
        if (x.startsWith('be')) return;
      }
      if (x === 'do' || x === 'does' || x === 'did') {
        const tense = x === 'did' ? 'pastSimple' : 'presentSimple';
        if (f.base.has(y)) return add([i, j], tense, y, subject);
        if (PRONOUNS.has(subjectOf(i))) add([i], tense, 'do', subject);
        return;
      }

      // A verb on its own: the word before it says which tense it can be.
      const p = subjectOf(i);
      const q = previous(previous(i));
      const noun = q >= 0 && DETERMINERS.has(at(q)) && !PRONOUNS.has(p);
      const before = at(i - 1);
      const isPast = f.past.has(x);
      const isBase = f.base.has(x);
      const isThird = f.third.has(x);
      if (x === 'used' && at(i + 1) === 'to') return eat(i + 2);
      if (DETERMINERS.has(before) && !EITHER.has(before)) return; // "the making", "a find"
      if (PLURAL.has(p)) {
        if (isBase && isPast) return add([i], pastTime ? 'pastSimple' : 'presentSimple', x, p);
        if (isPast) return add([i], 'pastSimple', f.past.get(x), p);
        if (isBase) return add([i], 'presentSimple', x, p);
      }
      if (SINGULAR.has(p) || EITHER.has(p) || noun) {
        if (isBase && isPast) { if (pastTime) add([i], 'pastSimple', x, p); else if (noun) return; else add([i], 'pastSimple', x, p); return; }
        if (isPast) return add([i], 'pastSimple', f.past.get(x), p);
        if (isThird) return add([i], 'presentSimple', f.third.get(x), p);
        return;
      }
      // No subject in sight ("and walked in"): only forms that can hardly be anything else.
      if (isPast && !isBase && !DOUBTFUL.has(x) && (irregular.has(f.past.get(x)) || /^(and|then|but)$/.test(before))) add([i], 'pastSimple', f.past.get(x), '');
    });
    return found;
  }

  // Where a phrase such as "'ve just reached" sits in a line: the tokens, or null.
  function places(words, phrase) {
    const wanted = split(phrase).map((w) => w.word).filter((w) => !ADVERBS.has(w) || w === 'not');
    if (!wanted.length) return null;
    let best = null;
    for (let start = 0; start < words.length; start++) {
      if (words[start].word !== wanted[0]) continue;
      const found = [start];
      for (let i = start + 1; i < words.length && found.length < wanted.length; i++) if (words[i].word === wanted[found.length]) found.push(i);
      if (found.length === wanted.length && (!best || found.at(-1) - found[0] < best.at(-1) - best[0])) best = found;
    }
    return best && best.at(-1) - best[0] <= wanted.length + 5 ? best : null;
  }

  const locate = (text, phrase) => {
    const words = split(text);
    const found = places(words, phrase);
    return found ? [...new Set(found.map((i) => words[i].at))] : null;
  };

  // A phrase that a model picked out of the line, in the same shape as find() gives.
  function fromPhrase(text, phrase, tense, base = '') {
    if (!TENSES.includes(tense)) return null;
    const words = split(text);
    const found = places(words, phrase)?.filter((i) => words[i].word !== 'not');
    if (!found?.length) return null;
    const main = words[found.at(-1)].word;
    const f = forms();
    const verb = String(base || '').toLowerCase() || f.pp.get(main) || f.ing.get(main) || f.past.get(main) || f.third.get(main) || main;
    let before = found[0] - 1;
    while (before >= 0 && ADVERBS.has(words[before].word)) before--;
    return match(words, found, tense, verb, words[before]?.word || '');
  }

  // ---- guessing the form ----

  const phraseIn = (tense, base, person) => {
    const singular = person === 'he';
    if (tense === 'presentSimple') return singular ? third(base) : base;
    if (tense === 'presentContinuous') return `${person === 'i' ? 'am' : singular ? 'is' : 'are'} ${ing(base)}`;
    if (tense === 'presentPerfect') return `${singular ? 'has' : 'have'} ${participle(base)}`;
    return past(base);
  };
  const CONTRAST = { presentSimple: ['presentContinuous', 'pastSimple'], presentContinuous: ['presentSimple', 'presentPerfect'],
    presentPerfect: ['pastSimple', 'presentSimple'], pastSimple: ['presentPerfect', 'presentSimple'] };

  // Three forms of the same verb to choose from, or null when this phrase does not make a fair question.
  function choices(found) {
    const person = found.subject === 'i' ? 'i' : /^(he|she|it)$/.test(found.subject) ? 'he' : /^(you|we|they)$/.test(found.subject) ? 'they' : '';
    if (!person || found.base === 'be' || found.parts.some((p) => p.role === 'not')) return null;
    const written = found.parts.filter((p) => p.role !== 'adverb').map((p) => {
      const word = p.text.toLowerCase().replace(/’/g, "'");
      return word === "'s" ? (found.tense === 'presentPerfect' ? 'has' : 'is') : CONTRACTED[word] || word;
    }).join(' ');
    const answer = phraseIn(found.tense, found.base, person);
    if (written !== answer) return null;
    const others = CONTRAST[found.tense].map((t) => phraseIn(t, found.base, person)).filter((o) => o !== answer);
    return { answer, options: [answer, ...new Set(others)] };
  }

  // The line with the verb taken out. A subject written onto its helper ("I've") stays.
  function gapped(text, found) {
    return String(text).split(' ').map((token, i) => {
      if (!found.tokens.includes(i)) return token;
      const tail = token.match(/[.,;:!?…"”)]*$/)[0];
      const short = token.match(/^(\p{L}+)['’](m|re|ve|s|d|ll)\b/u);
      return `${short && PRONOUNS.has(short[1].toLowerCase()) ? `${short[1]} ` : ''}___${tail}`;
    }).join(' ');
  }

  WT.tenses = { TENSES, find, locate, fromPhrase, choices, gapped };
})();
