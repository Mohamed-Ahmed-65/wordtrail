// Turns YouTube caption files into sentences, and holds the word helpers. No page access: testable on its own.
(() => {
  const WT = (globalThis.WT ||= {});
  const SENTENCE_END = /[.!?…]["'”’)\]]*$/;
  const WORD = /([\p{L}\p{M}]+(?:['’-][\p{L}\p{M}]+)*)/u;

  // Very common English words. They are not marked as "new", so the screen is not full of dots.
  const COMMON = new Set((
    'a about above across act actually add after again against age ago agree air all allow almost alone along already also although always am among an and animal another answer any anyone anything appear are area arm around arrive art as ask at away ' +
    'baby back bad bag ball bank base be bear beat beautiful became because become bed been before began begin behind being believe below best better between big bill bird bit black blood blue board boat body book born both bottom box boy break bring brother brought brown build building built burn bus business busy but buy by ' +
    'call came can cannot car care carry case cat catch caught cause cell center certain chair chance change check child children choose church city class clean clear climb close clothes cold color come common company complete consider continue control cook cool copy corner correct cost could count country couple course court cover create cross cry cup cut ' +
    'dad dance dark date daughter day dead deal dear death decide deep did die difference different difficult dinner direct do doctor does dog done door double down draw dream dress drink drive drop dry during ' +
    'each ear early earth east easy eat edge effect egg eight either else end enjoy enough enter even evening ever every everybody everyone everything exactly example except expect experience explain eye ' +
    'face fact fail fall family famous far farm fast fat father fear feel feet fell felt few field fight figure fill film final finally find fine finger finish fire first fish fit five floor fly follow food foot for force foreign forget form forward found four free friend from front fruit full fun future ' +
    'game garden gas gave general get gift girl give given glad glass go god goes going gold gone good got government great green grew ground group grow guess gun guy ' +
    'had hair half hall hand hang happen happy hard has hat hate have he head health hear heard heart heat heavy held hello help her here herself hi high hill him himself his history hit hold hole holiday home hope horse hospital hot hotel hour house how however huge human hundred hungry hurt husband ' +
    'i ice idea if imagine important in include increase indeed information inside instead interest into is it its itself ' +
    'job join joke jump just keep kept key kid kill kind king kitchen knee knew know known ' +
    'lady land language large last late later laugh law lay lead learn least leave led left leg less lesson let letter level lie life lift light like line lip list listen little live lived local long look lose lost lot loud love low luck lunch ' +
    'machine made mail main major make man many map mark market married matter may maybe me mean meat meet meeting member men message met middle might mile milk million mind mine minute miss mistake mix modern mom moment money month moon more morning most mother mountain mouth move movie much music must my myself ' +
    'name nation natural nature near nearly necessary neck need neighbor neither never new news next nice night nine no nobody noise none nor north nose not note nothing notice now number nurse ' +
    'object ocean of off offer office officer often oh oil ok okay old on once one only onto open opinion or orange order other others our out outside over own ' +
    'page paid pain paint pair paper parent park part particular party pass past path pay peace pen people per perfect perhaps period person pick picture piece pig pink place plan plane plant plate play player please point police poor popular position possible post pound power practice prepare present president pretty price probably problem produce program promise protect proud provide public pull push put ' +
    'quarter queen question quick quickly quiet quite race radio rain raise ran rather reach read ready real really reason receive record red remember repeat reply report rest result return rich ride right ring rise river road rock roll room root rose round row rule run ' +
    'sad safe said sail salt same sand sat save saw say school science sea search season seat second section see seed seem seen sell send sense sent sentence serious serve service set seven several shall shape share she sheet shelf ship shirt shoe shoot shop short shot should shoulder shout show shut sick side sign silver similar simple since sing single sir sister sit six size skill skin sky sleep slow slowly small smell smile smoke snow so soap social society soft soil sold soldier some somebody someone something sometimes son song soon sorry sort sound soup south space speak special speed spell spend spoke sport spread spring square stage stair stand star start state station stay steel step stick still stone stood stop store storm story straight strange street strong student study stuff stupid subject succeed success such sudden suddenly sugar suit summer sun supply support suppose sure surface surprise sweet swim system ' +
    'table tail take taken talk tall taste taught tax tea teach teacher team tear tell ten term test than thank that the their them themselves then there therefore these they thick thin thing think third this those though thought thousand three threw through throw thus ticket tie till time tiny tired title to today toe together told tomorrow tone tongue tonight too took tool tooth top total touch toward town toy trade train travel treat tree trial trip trouble truck true trust truth try tube turn twelve twenty twice two type ' +
    'ugly uncle under understand understood union unit until up upon us use used useful usual usually ' +
    'valley value various very view village visit voice vote wait wake walk wall want war warm was wash waste watch water wave way we weak wear weather week weight welcome well went were west wet what whatever wheel when where whether which while white who whole whom whose why wide wife wild will win wind window wine wing winter wire wise wish with within without woman women won wonder wood word work worker world worried worry worse worst worth would wound write writing written wrong wrote ' +
    'yard yeah year yellow yes yesterday yet you young your yourself youth zero zoo ' +
    "i'm i've i'll i'd you're you've you'll you'd he's she's it's we're we've we'll they're they've they'll that's there's here's what's who's let's don't doesn't didn't isn't aren't wasn't weren't can't couldn't won't wouldn't shouldn't haven't hasn't hadn't ain't gonna wanna gotta kinda sorta um uh hmm wow hey"
  ).split(' '));

  const normalize = (word) => String(word).toLowerCase().replace(/’/g, "'");
  const wordsIn = (text) => (String(text).match(new RegExp(WORD, 'gu')) || []).map(normalize);

  // ---- levels (CEFR): the lists are in data/levels.js ----

  const LEVELS = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
  let mine = 0; // the learner's level, 1 to 6; 0 until it is set
  let table = null;

  function levelTable() {
    if (table) return table;
    const data = WT.LEVEL_DATA;
    if (!data) return null;
    table = { level: new Map(), forms: new Map() };
    data.lists.forEach((list, i) => list.split(' ').forEach((w) => table.level.set(w, i + 1)));
    for (const pair of data.forms.split(' ')) table.forms.set(...pair.split(':'));
    return table;
  }

  // Simple endings: walks, walked, walking, stories, stopped.
  function stemsOf(w) {
    const stems = [];
    const add = (cut, tail = '') => stems.push(w.slice(0, -cut) + tail);
    if (w.endsWith("'s")) add(2);
    if (w.endsWith('ies')) add(3, 'y');
    if (w.endsWith('ied')) add(3, 'y');
    if (w.endsWith('es')) add(2);
    if (w.endsWith('s')) add(1);
    if (w.endsWith('ed')) { add(2); add(1); add(3); }
    if (w.endsWith('ing')) { add(3); add(3, 'e'); add(4); }
    if (w.endsWith('er') || w.endsWith('ly')) add(2);
    if (w.endsWith('est')) add(3);
    return stems.filter((s) => s.length > 1);
  }

  // 1 (A1) to 6 (C2), or 0 for a word no list has: a name, slang or a rare word.
  function levelOf(word) {
    const t = levelTable();
    if (!t) return 0;
    const w = normalize(word).replace(/'s$/, '');
    const easiest = (list) => Math.min(...list.map((s) => t.level.get(s)).filter(Boolean));
    let found = easiest([w, t.forms.get(w)]);
    if (found === Infinity) found = easiest(stemsOf(w));
    return found === Infinity ? 0 : found;
  }

  const setLevel = (name) => { mine = LEVELS.indexOf(name) + 1; };

  // True for a word the learner should know already: at or under their level.
  // With no level set, or for a word no list has, a short list of everyday words decides.
  function isCommon(word) {
    const w = normalize(word);
    if (w.length < 2) return true;
    const level = mine ? levelOf(w) : 0;
    if (level) return level <= mine;
    return COMMON.has(w) || stemsOf(w).some((s) => COMMON.has(s));
  }

  // One entry per timed chunk: a word in automatic captions, a whole caption in written ones.
  function pieces(json) {
    const out = [];
    for (const event of json?.events || []) {
      if (!event.segs) continue;
      const start = event.tStartMs / 1000;
      const end = start + (event.dDurationMs || 0) / 1000;
      const byWord = event.segs.some((s) => s.tOffsetMs);
      const parts = byWord
        ? event.segs.map((s) => [s.utf8, start + (s.tOffsetMs || 0) / 1000])
        : [[event.segs.map((s) => s.utf8).join(''), start]];
      for (const [raw, at] of parts) {
        const text = String(raw || '').replace(/\s+/g, ' ').replace(/^\s*(>>|-)\s*/, '').trim();
        if (text) out.push({ text, start: at, end: Math.max(end, at + 0.3), byWord });
      }
    }
    out.sort((a, b) => a.start - b.start);
    for (let i = 0; i < out.length - 1; i++) out[i].end = Math.max(out[i].start + 0.05, Math.min(out[i].end, out[i + 1].start));
    return out;
  }

  // Joins the chunks into sentences short enough to read at a glance.
  function sentences(json) {
    const lines = [];
    let group = []; // the chunks of the sentence being built
    const size = (list) => list.reduce((n, p) => n + p.text.split(' ').length, 0);
    // A written caption has one time for all its words: spread them by their length.
    const times = (piece) => {
      let seen = 0;
      return piece.text.split(' ').map((word) => {
        const at = piece.byWord ? piece.start : piece.start + ((piece.end - piece.start) * seen) / piece.text.length;
        seen += word.length + 1;
        return at;
      });
    };
    const emit = (list) => lines.push({ start: list[0].start, end: list[list.length - 1].end, text: list.map((p) => p.text).join(' '), translation: '', times: list.flatMap(times),
      // Where the times are real (automatic captions), a word ends where the next one begins.
      ends: list.flatMap((p, i) => (p.byWord ? [list[i + 1]?.start ?? p.end] : p.text.split(' ').map(() => undefined))) });
    const flush = () => { if (group.length) emit(group); group = []; };
    for (const piece of pieces(json)) {
      if (/^[[(♪][^\])]*[\])♪]$/.test(piece.text)) { flush(); continue; } // (Laughter), [Music]
      const last = group[group.length - 1];
      // A silence ends the sentence. Word timings hide it in the end time, so compare the starts too.
      if (last && (piece.start - last.end > 1.5 || (piece.byWord && piece.start - last.start > 1.6 && size(group) >= 3))) flush();
      // Automatic captions have no punctuation: when a line fills up, cut it at the speaker's longest breath.
      while (group.length && size(group) + piece.text.split(' ').length > (piece.byWord ? 14 : 20)) {
        if (!piece.byWord || group.length < 6) { flush(); break; }
        let cut = group.length;
        let longest = 0;
        for (let i = 5; i <= group.length; i++) {
          const gap = (i < group.length ? group[i] : piece).start - group[i - 1].start;
          if (gap >= longest) { longest = gap; cut = i; }
        }
        emit(group.slice(0, cut));
        group = group.slice(cut);
      }
      group.push(piece);
      if (SENTENCE_END.test(piece.text) || (size(group) >= 11 && /[,;:]$/.test(piece.text))) flush();
    }
    flush();
    return lines;
  }

  // A word the automatic captions do not have (a number, a name heard differently) is placed between the
  // words around it that they do have, by length. Its old estimate must not hold the real times back.
  function between(line, found) {
    const sizes = line.text.split(' ').map((token) => token.length + 1);
    for (let i = 0; i < sizes.length; i++) {
      if (found.has(i)) continue;
      let next = i;
      while (next < sizes.length && !found.has(next)) next++;
      const from = Math.max(0, i - 1); // the found word before, when there is one
      const left = i ? line.times[from] : Math.min(line.start, line.times[next] ?? line.start);
      const right = next < sizes.length ? line.times[next] : Math.max(line.end, left);
      const whole = sizes.slice(from, next).reduce((sum, n) => sum + n, 0);
      for (let k = i, gone = i ? sizes[from] : 0; k < next; gone += sizes[k], k++) line.times[k] = left + ((right - left) * gone) / whole;
      i = next;
    }
  }

  // Written captions say when a sentence is shown, not when each word is said. The automatic captions of the
  // same video do, so line the two up and take the real times. Sets line.ends where a word was found.
  function align(lines, json) {
    const heard = [];
    for (const event of json?.events || []) {
      for (const seg of event.segs || []) {
        const start = (event.tStartMs + (seg.tOffsetMs || 0)) / 1000;
        for (const id of wordsIn(seg.utf8 || '')) heard.push({ id, start });
      }
    }
    heard.sort((a, b) => a.start - b.start);
    let first = 0;
    for (const line of lines) {
      while (first < heard.length && heard[first].start < line.start - 2) first++;
      const near = [];
      for (let i = first; i < heard.length && heard[i].start <= line.end + 2; i++) near.push({ ...heard[i], next: heard[i + 1]?.start });
      const tokens = line.text.split(' ').map((token) => wordsIn(token)[0] || '');
      // Longest common run, in order.
      const table = Array.from({ length: tokens.length + 1 }, () => new Array(near.length + 1).fill(0));
      for (let i = tokens.length - 1; i >= 0; i--) {
        for (let j = near.length - 1; j >= 0; j--) {
          table[i][j] = tokens[i] === near[j].id ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        }
      }
      line.ends = [];
      const found = new Set();
      for (let i = 0, j = 0; i < tokens.length && j < near.length;) {
        if (tokens[i] === near[j].id) {
          line.times[i] = near[j].start;
          line.ends[i] = near[j].next ?? line.end;
          found.add(i);
          i++; j++;
        } else if (table[i][j + 1] >= table[i + 1][j]) j++;
        else i++;
      }
      if (found.size) between(line, found);
      for (let i = 1; i < line.times.length; i++) line.times[i] = Math.max(line.times[i], line.times[i - 1]);
    }
    return lines;
  }

  // The stretch of video in which word number i of a sentence is said.
  function span(line, i) {
    const at = line.times?.[i];
    if (at === undefined) return { start: line.start, end: line.end };
    const next = line.times[i + 1] ?? line.end;
    const longest = 0.45 + 0.09 * line.text.split(' ')[i].length; // trims the silence after a word
    if (line.ends?.[i] !== undefined) return { start: Math.max(0, at - 0.06), end: Math.min(line.ends[i], at + longest) + 0.06 };
    return { start: Math.max(0, at - 0.35), end: Math.min(Math.max(next, at + 0.3), at + longest) + 0.35 };
  }

  // Gives each sentence the translated captions that overlap it in time the most.
  function addTranslation(lines, json) {
    const parts = lines.map(() => []);
    let first = 0;
    for (const piece of pieces(json)) {
      while (first < lines.length - 1 && lines[first].end <= piece.start) first++;
      let best = -1;
      let most = 0;
      for (let i = first; i < lines.length && lines[i].start < piece.end; i++) {
        const overlap = Math.min(lines[i].end, piece.end) - Math.max(lines[i].start, piece.start);
        if (overlap > most) { most = overlap; best = i; }
      }
      if (best >= 0) parts[best].push(piece.text);
    }
    lines.forEach((line, i) => { line.translation = parts[i].join(' '); });
    return lines;
  }

  // Index of the sentence being spoken (or just spoken) at this moment, or -1.
  function lineAt(lines, time) {
    let low = 0;
    let high = lines.length - 1;
    let found = -1;
    while (low <= high) {
      const middle = (low + high) >> 1;
      if (lines[middle].start <= time + 0.05) { found = middle; low = middle + 1; } else high = middle - 1;
    }
    return found;
  }

  // Which expected words the learner got, keeping order (longest common run).
  function compare(expected, typed) {
    const want = wordsIn(expected);
    const got = wordsIn(typed);
    const table = Array.from({ length: want.length + 1 }, () => new Array(got.length + 1).fill(0));
    for (let i = want.length - 1; i >= 0; i--) {
      for (let j = got.length - 1; j >= 0; j--) {
        table[i][j] = want[i] === got[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }
    const marked = [];
    for (let i = 0, j = 0; i < want.length;) {
      if (want[i] === got[j]) { marked.push({ word: want[i], hit: true }); i++; j++; }
      else if (j < got.length && table[i][j + 1] >= table[i + 1][j]) j++;
      else { marked.push({ word: want[i], hit: false }); i++; }
    }
    return { marked, hits: table[0][0], total: want.length };
  }

  // How much of this video the learner is likely to follow, and which words are new.
  function study(lines, marks) {
    let total = 0;
    let known = 0;
    const fresh = new Map();
    lines.forEach((line, index) => {
      for (const word of wordsIn(line.text)) {
        total++;
        const mark = marks[word];
        if (mark === 'known' || (!mark && isCommon(word))) { known++; continue; }
        const entry = fresh.get(word) || { word, count: 0, line: index, mark: mark || 'new' };
        entry.count++;
        fresh.set(word, entry);
      }
    });
    return {
      percent: total ? Math.round((100 * known) / total) : 0,
      words: [...fresh.values()].sort((a, b) => b.count - a.count || b.word.length - a.word.length)
    };
  }

  WT.subs = { WORD, LEVELS, normalize, wordsIn, isCommon, levelOf, setLevel, pieces, sentences, align, span, addTranslation, lineAt, compare, study };
})();
