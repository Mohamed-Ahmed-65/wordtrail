// "My level": where the learner stands, the words to learn next, and the level test.
import * as store from './words.js';
import { buildTest, score } from './placement.js';

const WT = globalThis.WT;
const { el, send, t, subs, speak, iconButton } = WT;
const BATCH = 10;

let test = null; // { items, answers, result }
let note = '';

const bar = (parts, label) => el('div', { className: 'meter', role: 'img', 'aria-label': label }, parts.map(([share, kind]) => {
  const part = el('i', { className: kind });
  part.style.width = `${share}%`;
  return part;
}));
const listsOf = () => WT.LEVEL_DATA.lists.map((list) => list.split(' '));

// Chrome's translator may first have to download a language, which can take long or never answer.
const within = (ms, promise) => Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error('too slow')), ms))]);

// Makes cards for the words: an easy English meaning from the bundled dictionary, Arabic from Chrome's
// own translator when there is one, and the AI only for words neither of them covers.
async function addBatch(candidates, prefs) {
  let translator = null;
  if (prefs.help !== 'en' && globalThis.Translator) {
    try {
      translator = await within(6000, globalThis.Translator.create({ sourceLanguage: 'en', targetLanguage: prefs.native }));
    } catch {
      // the cards keep their English meaning
    }
  }
  const entries = [];
  const lacking = [];
  for (const word of candidates) {
    if (entries.length === BATCH) break;
    const definition = WT.DEFINITIONS?.[word] || '';
    let meaning = '';
    if (translator) {
      try { meaning = await within(2000, translator.translate(word)); } catch { translator = null; /* English only from here */ }
    }
    if (definition || meaning) entries.push({ word, card: { definition, meaning } });
    else lacking.push(word);
  }
  translator?.destroy?.();
  if (entries.length < BATCH && lacking.length) {
    try {
      const found = await send({ type: 'define', words: lacking.slice(0, BATCH - entries.length) });
      for (const d of found) entries.push({ word: d.word.toLowerCase(), card: { meaning: d.meaning || '', definition: d.definition || '' } });
    } catch {
      // without a key these words wait until they can be explained
    }
  }
  return entries.length ? send({ type: 'addWords', entries }) : 0;
}

// Whether Arabic meanings are ready on this computer, without starting a download.
async function canTranslate(prefs) {
  if (prefs.help === 'en' || !globalThis.Translator) return false;
  try {
    return (await within(1500, globalThis.Translator.availability({ sourceLanguage: 'en', targetLanguage: prefs.native }))) === 'available';
  } catch {
    return false;
  }
}

async function overview({ words, marks, prefs, placement }, redraw) {
  const names = subs.LEVELS;
  const mine = names.indexOf(prefs.level);
  const target = names.indexOf(prefs.target);
  const lists = listsOf();
  const change = async (patch) => { await send({ type: 'setPrefs', patch }); await redraw(true); };

  const rows = names.slice(0, Math.max(mine, target) + 1).map((name, i) => {
    const total = lists[i].length;
    const known = lists[i].filter((w) => marks[w] === 'known').length;
    const learning = lists[i].filter((w) => marks[w] === 'learning').length;
    const have = i <= mine;
    const detail = have ? (known || learning ? t('levelHaveMore', { k: known, l: learning }) : t('levelHave')) : t('levelCount', { k: known, l: learning, n: total });
    return el('li', { className: have ? 'have' : i === mine + 1 ? 'next' : '' },
      el('b', { textContent: name, dir: 'ltr' }),
      bar(have ? [[100, 'have']] : [[(100 * known) / total, 'known'], [(100 * learning) / total, 'learning']], `${name}: ${detail}`),
      el('span', { textContent: detail }));
  });

  // The next words: one level up, the most common first.
  const from = Math.min(names.length - 1, mine + 1);
  const saved = new Set(words.map((w) => w.word.toLowerCase()));
  const unmet = lists[from].filter((w) => w.length > 1 && !marks[w] && !saved.has(w));
  // Show only words that can get a meaning now, so what is listed is what gets added.
  const explained = unmet.filter((w) => WT.DEFINITIONS?.[w]);
  const fresh = !explained.length || (await canTranslate(prefs)) ? unmet : explained;
  const shown = fresh.slice(0, BATCH);

  const add = el('button', { type: 'button', className: 'btn primary', textContent: t('addBatch', { n: shown.length }) });
  add.addEventListener('click', async () => {
    add.disabled = true;
    add.textContent = t('preparing');
    try {
      const added = await addBatch(fresh.slice(0, 40), prefs);
      note = added ? t('added', { n: added }) : t('noMeanings');
    } catch (e) {
      note = e.message;
    }
    await redraw();
  });

  return [
    el('header', { className: 'hero' },
      el('div', {}, el('h1', {}, `${t('yourLevel')} `, el('bdi', { textContent: prefs.level })),
        el('p', { className: 'muted', textContent: prefs.tested ? t('levelMeans') : t('notTested') })),
      el('a', { className: `btn big ${prefs.tested ? '' : 'primary'}`, href: '#level/test', textContent: t(prefs.tested ? 'testAgain' : 'takeTest') })),
    el('section', { className: 'panel' },
      el('header', { className: 'row between' }, el('h2', { textContent: t('roadTo', { l: prefs.target }) }),
        el('div', { className: 'seg', role: 'group', 'aria-label': t('goalLevel') }, ['B1', 'B2', 'C1'].map((name) => el('button', {
          type: 'button', textContent: name, 'data-target': name, 'aria-pressed': String(prefs.target === name), onclick: () => change({ target: name })
        })))),
      el('ol', { className: 'ladder' }, rows),
      placement?.scores ? el('p', { className: 'muted small', textContent: `${t('lastTest')} ${Object.entries(placement.scores).map(([name, v]) => `${name} ${v}%`).join(' · ')}` }) : null),
    el('section', { className: 'panel upcoming' },
      el('header', { className: 'row between' }, el('h2', { textContent: t('nextWords', { l: names[from] }) }), shown.length ? add : null),
      note ? el('p', { className: 'muted small note', role: 'status', textContent: note }) : null,
      shown.length
        ? el('ul', { className: 'nextlist' }, shown.map((word) => el('li', { 'data-word': word },
          iconButton('sound', t('fromDictionary'), () => speak(word), { className: 'ib' }),
          el('div', { dir: 'ltr' }, el('strong', { textContent: word }), el('span', { textContent: WT.DEFINITIONS?.[word] || '' })),
          WT.ask.button(() => ({ kind: 'word', word })),
          el('button', {
            type: 'button', className: 'btn small', textContent: t('iKnow'),
            onclick: async () => { await send({ type: 'mark', words: [word], status: 'known' }); await redraw(); }
          }))))
        : el('p', { className: 'muted', textContent: t('levelDone') })),
    el('p', { className: 'muted small', textContent: t('listsCredit') })
  ];
}

// ---- the test ----

async function answer(yes, redraw) {
  if (!test || test.answers.length >= test.items.length) return;
  test.answers.push(yes);
  if (test.answers.length === test.items.length) {
    test.result = score(test.items, test.answers);
    await store.savePlacement({ at: Date.now(), ...test.result });
    await send({ type: 'setPrefs', patch: { level: test.result.level, tested: true } });
    await redraw(true);
  } else await redraw();
}

let redrawTest = null;
document.addEventListener('keydown', (event) => {
  if (location.hash !== '#level/test' || !test || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
  if (event.key === '1' || event.key === '2') answer(event.key === '2', redrawTest);
});

function testView(redraw) {
  redrawTest = redraw;
  test ||= { items: buildTest(WT.LEVEL_DATA.lists), answers: [] };
  const { items, answers, result } = test;
  if (result) {
    return [el('section', { className: 'panel test result' },
      el('p', { className: 'muted', textContent: t('yourResult') }),
      el('h1', { textContent: result.level, dir: 'ltr' }),
      el('p', { textContent: result.below ? t('belowA1') : t('resultMeans', { l: result.level }) }),
      el('ol', { className: 'ladder' }, Object.entries(result.scores).map(([name, value]) => el('li', {},
        el('b', { textContent: name, dir: 'ltr' }), bar([[value, 'known']], `${name}: ${value}%`), el('span', { textContent: `${value}%` })))),
      result.unsure ? el('p', { className: 'error', textContent: t('unsure') }) : null,
      el('p', { className: 'muted small', textContent: t('testLimits') }),
      el('div', { className: 'row' },
        el('a', { className: 'btn primary', href: '#level', textContent: t('seeWords') }),
        el('button', { type: 'button', className: 'btn', textContent: t('testAgain'), onclick: () => { test = null; redraw(); } })))];
  }
  const item = items[answers.length];
  return [el('section', { className: 'panel test' },
    bar([[(100 * answers.length) / items.length, 'known']], `${answers.length} / ${items.length}`),
    el('p', { className: 'muted small', dir: 'ltr', textContent: `${answers.length + 1} / ${items.length}` }),
    el('p', { textContent: t('doYouKnow') }),
    el('h1', { className: 'ask-word', textContent: item.word, dir: 'ltr' }),
    el('div', { className: 'row' },
      el('button', { type: 'button', className: 'btn big no', textContent: t('knowNo'), onclick: () => answer(false, redraw) }),
      el('button', { type: 'button', className: 'btn big primary yes', textContent: t('knowYes'), onclick: () => answer(true, redraw) })),
    el('p', { className: 'muted small', textContent: t('testRules') }))];
}

export function levelPage(data, address, redraw) {
  if (address[0] === 'test') return testView(redraw);
  test = null;
  return overview(data, redraw);
}
