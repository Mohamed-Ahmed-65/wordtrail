// The list of saved words, grouped by level with the phrases on their own (or newest first, by the day they were
// saved), and everything about one word beside it: hover a row to look, press it to keep it there.
import { STATE } from './scheduler.js';
import { dateText, atNoon } from './history.js';
import { today } from './words.js';

const WT = globalThis.WT;
const { el, send, t, subs } = WT;

const GROUPS = [...subs.LEVELS, 'chunks', 'other'];
const HOVER = 300;
const narrow = matchMedia('(max-width: 899px)');

// Kept across redraws: a change elsewhere must not close what is being read.
let tab = 'all';
const folds = new Map(); // groups opened or folded by hand: name -> open
let picked = ''; // the word shown beside the list
let pinned = false; // chosen by a press, so that passing over others leaves it there
const looked = new Map(); // dictionary answers already had
let translator = null;

const groupName = (name) => (name === 'chunks' ? t('wlChunks') : name === 'other' ? t('wlOther') : name);
const phrase = (w) => (w.chunk ? WT.chunks.lookup(w.word) : null);
const levelOf = (w) => (w.chunk ? phrase(w)?.level || '' : subs.LEVELS[subs.levelOf(w.word) - 1] || '');
const groupOf = (w) => (w.chunk ? 'chunks' : levelOf(w) || 'other');

// "Today", "Yesterday", then the date.
function dayName(key) {
  if (key === today()) return t('scToday');
  if (key === today(atNoon(new Date(), -1))) return t('scYesterday');
  return dateText(new Date(`${key}T12:00`), { day: 'numeric', month: 'long', ...(key.slice(0, 4) !== today().slice(0, 4) ? { year: 'numeric' } : {}) });
}

// Newest first, under the day each was saved.
function byDay(words) {
  const days = new Map();
  for (const w of [...words].sort((a, b) => (b.created || 0) - (a.created || 0))) {
    const key = today(new Date(w.created || 0));
    if (!days.has(key)) days.set(key, []);
    days.get(key).push(w);
  }
  return days;
}

export function stateOf(w) {
  const card = w.cards.meaning;
  if (card.state === STATE.new) return ['new', 'qNew'];
  if (card.state !== STATE.review) return ['learning', 'qLearning'];
  return card.scheduled_days >= 21 ? ['mature', 'mature'] : ['young', 'young'];
}

async function arabicOf(word, language) {
  if (!globalThis.Translator) return '';
  try {
    if (!translator) {
      const pair = { sourceLanguage: 'en', targetLanguage: language };
      if ((await Translator.availability(pair)) !== 'available') return '';
      translator = await Translator.create(pair);
    }
    return await translator.translate(word);
  } catch {
    return '';
  }
}

// What is being changed on a card, kept here so that a redraw does not lose what was typed.
export function wordDraft(w, arabic) {
  const listed = phrase(w);
  const meaning = (arabic ? w.card?.meaning || listed?.arabic : w.card?.definition || listed?.meaning) || '';
  return { word: w.word, key: arabic ? 'meaning' : 'definition', meaning, was: meaning, memo: w.memo || '' };
}

// The meaning and one's own note. `done` is called once they are saved, or given up.
export function wordEditor(draft, done) {
  const problem = el('p', { className: 'error', role: 'status', dir: 'auto' });
  const meaning = el('textarea', {
    className: 'edit-meaning', rows: 2, dir: 'auto', maxLength: 300, placeholder: t('editMeaningHint'), value: draft.meaning,
    oninput: (e) => { draft.meaning = e.target.value; },
    onkeydown: (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit(); } }
  });
  const memo = el('textarea', { rows: 3, dir: 'auto', maxLength: 500, placeholder: t('myNoteHint'), value: draft.memo, oninput: (e) => { draft.memo = e.target.value; } });
  const save = el('button', { type: 'submit', className: 'btn primary', textContent: t('editSave') });
  return el('form', {
    className: 'edit-word',
    onsubmit: async (e) => {
      e.preventDefault();
      save.disabled = true;
      try {
        // A meaning nobody touched is left for the dictionary or the AI to improve.
        await send({ type: 'editWord', word: draft.word, memo: draft.memo, ...(draft.meaning !== draft.was ? { [draft.key]: draft.meaning } : {}) });
        done();
      } catch (error) {
        problem.textContent = error.message;
        save.disabled = false;
      }
    },
    onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); done(); } }
  },
    el('label', {}, el('span', { textContent: t('editMeaning') }), meaning),
    el('label', {}, el('span', { textContent: t('myNote') }), memo),
    el('div', { className: 'row' }, el('button', { type: 'button', className: 'btn', textContent: t('editCancel'), onclick: () => done() }), save),
    problem);
}

// `h` is what the app already knows how to do: { prefs, marks, arabic, speaker, dictionary, watchUrl }.
export function wordList(h) {
  const side = el('aside', { className: 'wl-side', 'aria-live': 'polite' });
  const tabs = el('div', { className: 'wl-tabs', role: 'group', 'aria-label': t('myLevel') });
  const groups = el('div', { className: 'wl-groups' });
  const legend = el('p', { className: 'wl-legend' }, [['new', 'qNew'], ['learning', 'qLearning'], ['young', 'young'], ['mature', 'mature']].map(([state, label]) => el('span', {}, el('i', { className: state }), t(label))));
  const node = el('div', { className: 'wl' }, el('div', { className: 'wl-main' }, tabs, legend, groups), side);
  const open = () => h.prefs.translation === 'always';
  let shown = [];
  let editing = null;
  let filling = 0;
  let hover = 0;

  const markPicked = () => {
    for (const row of groups.querySelectorAll('li')) row.classList.toggle('picked', row.dataset.word === picked);
  };

  function show(word, pin) {
    if (editing && editing.word !== word) editing = null;
    picked = word;
    pinned = pin;
    markPicked();
    drawSide();
  }

  function row(w) {
    const [state, label] = stateOf(w);
    const listed = phrase(w);
    const gist = h.arabic() ? w.card?.meaning || listed?.arabic : w.card?.definition || listed?.meaning;
    const li = el('li', { 'data-word': w.word, className: w.word === picked ? 'picked' : '' },
      el('div', { className: 'top' },
        el('button', { type: 'button', className: 'wl-open', onclick: () => show(w.word, true) },
          el('strong', { dir: 'ltr', className: w.chunk ? 'piece' : '', textContent: w.word })),
        WT.levelTag(levelOf(w)),
        h.speaker(w),
        el('div', { className: 'wl-gist', dir: 'auto' }, gist ? (h.arabic() ? WT.veil(gist, open()) : el('p', { dir: 'ltr', textContent: gist })) : null),
        el('span', { className: `tag ${state}`, title: t(label), textContent: t(label) })));
    li.addEventListener('click', (event) => { if (!event.target.closest('button, a')) show(w.word, true); });
    li.addEventListener('pointerenter', (event) => {
      clearTimeout(hover);
      if (event.pointerType === 'mouse' && !pinned && !narrow.matches) hover = setTimeout(() => show(w.word, false), HOVER);
    });
    li.addEventListener('pointerleave', () => clearTimeout(hover));
    return li;
  }

  // The sentence it was met in, with the common phrases in it coloured and the word itself marked.
  function said(w) {
    const mark = (text) => {
      const at = w.chunk ? -1 : text.toLowerCase().indexOf(w.word.toLowerCase());
      if (at < 0) return [text];
      return [text.slice(0, at), el('mark', { textContent: text.slice(at, at + w.word.length) }), text.slice(at + w.word.length)];
    };
    return el('div', { className: 'dict-block' }, el('h4', { textContent: t('wlSaid') }),
      el('p', { className: 'wl-sentence', dir: 'ltr' }, WT.chunks.group(w.sentence, mark, h.prefs.chunks), ' ', h.speaker(w, true)),
      w.translation && h.arabic() ? WT.veil(w.translation, open()) : null,
      w.url ? el('a', { href: h.watchUrl(w), target: '_blank', rel: 'noopener', textContent: t('watchAgain') }) : null);
  }

  function drawSide() {
    const w = shown.find((x) => x.word === picked) || null;
    side.classList.toggle('open', Boolean(w));
    if (!w) {
      side.replaceChildren(el('p', { className: 'muted wl-hint', textContent: t('wlPick') }));
      return;
    }
    const c = w.card || {};
    const listed = phrase(w);
    const [state, label] = stateOf(w);
    const arabic = h.arabic();
    const due = w.cards.meaning.state === STATE.new ? '' : `${t('nextDue')}: ${dateText(new Date(w.cards.meaning.due), {})}`;
    const dictBox = el('div');
    const quickBox = el('div');
    const note = el('p', { className: 'muted', role: 'status', dir: 'auto' });
    const line = (title, text) => (text ? el('div', { className: 'wl-field' }, el('small', { textContent: title }), el('p', { dir: 'auto', textContent: text })) : null);
    const known = h.marks[w.word.toLowerCase()] === 'known';
    // What the card was saved with. Without AI it came from the dictionary, which is about to be shown in full.
    const fromAi = Boolean(c.tip || c.exampleMeaning);
    const saved = el('div', {},
      !c.definition && listed?.meaning ? el('p', { className: 'wl-definition', dir: 'ltr', textContent: listed.meaning }) : null,
      c.definition ? el('p', { className: 'wl-definition', dir: 'ltr', textContent: c.definition }) : null,
      c.ipa ? el('p', { className: 'muted', dir: 'ltr', textContent: `/${c.ipa.replaceAll('/', '')}/` }) : null,
      line(t('synonyms'), c.synonyms),
      line(t('example'), [c.example, arabic ? c.exampleMeaning : ''].filter(Boolean).join('\n')),
      line(t('tip'), arabic ? c.tip : ''));
    const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn small ${kind}`, textContent: text, onclick });

    // Saved with a full explanation from AI: nothing more to ask it for.
    const ai = fromAi ? null : button(t('explainAi'), async () => {
      ai.disabled = true;
      note.textContent = t('thinking');
      try {
        await send({ type: 'card', word: w.word, sentence: w.sentence === w.word ? '' : w.sentence });
        note.textContent = '';
      } catch (e) {
        note.textContent = e.message;
        ai.disabled = false;
      }
    }, 'primary');

    const changing = editing?.word === w.word;
    // (replaceChildren writes a missing part out as the word "null", so the empty ones are dropped.)
    side.replaceChildren(...[
      el('header', {},
        el('strong', { dir: 'ltr', textContent: w.word }),
        WT.levelTag(levelOf(w)),
        h.speaker(w),
        h.dictionary(w),
        WT.iconButton('close', t('wlClose'), () => show('', false))),
      el('p', { className: 'wl-state' }, el('span', { className: `tag ${state}`, textContent: t(label) }), ' ', el('span', { className: 'muted small', textContent: due })),
      changing ? wordEditor(editing, () => { editing = null; drawSide(); }) : null,
      !changing && w.memo ? el('p', { className: 'memo', dir: 'auto', textContent: w.memo }) : null,
      changing ? null : arabic && (c.meaning || listed?.arabic) ? WT.veil(c.meaning || listed.arabic, open(), 'dict-arabic') : quickBox,
      changing ? null : saved,
      changing ? null : dictBox,
      !changing && w.sentence && w.sentence !== w.word ? said(w) : null,
      changing ? null : el('div', { className: 'row' },
        ai,
        WT.ask.button(() => ({ kind: w.chunk ? 'line' : 'word', word: w.word, text: w.word, sentence: w.sentence }), { label: true, className: 'btn small' }),
        w.chunk ? null : button(known ? t('unknow') : t('know'), () => send({ type: 'mark', words: [w.word], status: known ? 'learning' : 'known' }).catch((e) => { note.textContent = e.message; })),
        button(t('editWord'), () => { editing = wordDraft(w, arabic); pinned = true; drawSide(); side.querySelector('.edit-word textarea')?.focus(); }),
        button(t('delete'), () => { if (confirm(t('confirmDelete', { w: w.word }))) { picked = ''; send({ type: 'deleteWord', word: w.word }); } }, 'danger')),
      note].filter(Boolean));

    if (w.chunk || changing) return;
    const id = w.word.toLowerCase();
    if (arabic && !c.meaning) arabicOf(w.word, h.prefs.native).then((text) => { if (text && quickBox.isConnected) quickBox.replaceChildren(WT.veil(text, open(), 'dict-arabic')); });
    const put = (dict) => {
      const data = arabic ? dict : { ...dict, entries: dict.entries.map((e) => ({ ...e, senses: e.senses.map((s) => ({ ...s, arabic: [] })) })) };
      dictBox.replaceChildren(WT.wordInfo(data, { open: open() }));
      if (!fromAi && dict.entries.length) saved.remove();
    };
    if (looked.has(id)) return put(looked.get(id));
    dictBox.replaceChildren(el('p', { className: 'muted', textContent: t('thinking') }));
    send({ type: 'lookup', word: id }).then((dict) => {
      if (dict.entries.length) looked.set(id, dict);
      if (dictBox.isConnected) put(dict);
    }, (e) => { if (dictBox.isConnected) dictBox.replaceChildren(el('p', { className: 'muted', dir: 'auto', textContent: e.message })); });
  }

  // The first rows go in now, the rest a handful at a time, so the page never stalls on a long list.
  // Someone already far down gets them all at once, so a redraw does not move them.
  function drawGroups() {
    const mine = ++filling;
    const by = new Map(GROUPS.map((name) => [name, []]));
    for (const w of shown) by.get(groupOf(w)).push(w);
    if (tab !== 'all' && tab !== 'latest' && !by.get(tab)?.length) tab = 'all';

    const chip = (name, label, count) => el('button', {
      type: 'button', 'aria-pressed': String(tab === name), 'data-level': name,
      onclick: () => { tab = name; drawGroups(); }
    }, el('span', { textContent: label }), count ? el('b', { textContent: count }) : null);
    tabs.replaceChildren(chip('all', t('wlAll'), shown.length), chip('latest', t('wlLatest')),
      ...GROUPS.filter((name) => by.get(name).length).map((name) => chip(name, groupName(name), by.get(name).length)));

    const waiting = []; // [list, word], in the order they appear
    const sections = tab === 'latest' ? [...byDay(shown)] : GROUPS.filter((name) => by.get(name).length && (tab === 'all' || tab === name)).map((name) => [name, by.get(name)]);
    legend.hidden = !shown.length;
    groups.replaceChildren(...sections.map(([name, words], i) => {
      const list = el('ul', { className: 'wordlist' });
      for (const w of words) waiting.push([list, w]);
      // In Latest the last two days stand open and older ones wait folded; a choice made by hand is kept.
      const box = el('details', { className: 'wl-group', open: tab === name || (folds.get(name) ?? !(tab === 'latest' && i > 1)) },
        el('summary', {}, subs.LEVELS.includes(name) ? WT.levelTag(name) : el('span', { textContent: tab === 'latest' ? dayName(name) : groupName(name) }), el('small', { textContent: words.length })),
        list);
      box.addEventListener('toggle', () => { folds.set(name, box.open); });
      return box;
    }));
    if (!shown.length) groups.replaceChildren(el('p', { className: 'muted', textContent: t('wlNothing') }));

    let done = 0;
    const more = (size) => {
      if (mine !== filling) return;
      for (const [list, w] of waiting.slice(done, done += size)) list.append(row(w));
      if (done < waiting.length) setTimeout(() => more(150), 16);
    };
    more(scrollY > 600 ? waiting.length : 60);
  }

  node.addEventListener('keydown', (event) => { if (event.code === 'Escape' && picked) show('', false); });

  return {
    node,
    fill(words) {
      shown = words;
      drawGroups();
      drawSide();
    }
  };
}
