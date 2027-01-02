// A word explained from the dictionary (dictionary.js), drawn the same way on the video and in the app.
// Also the Arabic that waits behind a blur until it is asked for.
(() => {
  const WT = globalThis.WT;
  const { el, t } = WT;

  // Arabic, out of focus until pressed. `open` shows it straight away.
  function veil(text, open = false, className = '') {
    if (open) return el('p', { className, dir: 'auto', textContent: text });
    const node = el('button', { type: 'button', className: `veil ${className}`, dir: 'auto', textContent: text, title: t('showArabic'), 'aria-label': t('showArabic') });
    node.addEventListener('click', (event) => {
      event.stopPropagation();
      node.classList.add('open');
      node.removeAttribute('aria-label'); // now the words themselves are what is read
    });
    return node;
  }

  const POS = { noun: 'posNoun', verb: 'posVerb', adjective: 'posAdj', adverb: 'posAdv', preposition: 'posPrep', conjunction: 'posConj', pronoun: 'posPron', interjection: 'posInter', determiner: 'posDet', phrase: 'posPhrase' };
  const FORMS = ['third', 'past', 'participle', 'ing', 'plural', 'more', 'most'];

  // Common phrases this word is part of.
  function chunksWith(word) {
    if (!WT.chunks || !word || word.includes(' ')) return [];
    return WT.chunks.all().filter((c) => c.words.includes(word)).slice(0, 5);
  }

  const chunkList = (word) => {
    const list = chunksWith(word);
    if (!list.length) return null;
    return el('div', { className: 'dict-block' }, el('h4', { textContent: t('inPhrases') }),
      el('ul', { className: 'dict-chunks' }, list.map((c) => el('li', { 'data-level': c.level },
        el('b', { dir: 'ltr', textContent: c.phrase }), el('i', { className: 'lv', 'data-level': c.level, textContent: c.level }),
        el('span', { dir: 'ltr', textContent: c.meaning })))));
  };

  // `arabic` is a meaning already known (a saved card, Chrome's translator); `english` hides Arabic altogether
  // until asked for, which `veil` does anyway.
  function wordInfo(data, { arabic = '', open = false } = {}) {
    const meaning = arabic || data.entries.flatMap((e) => e.senses.flatMap((s) => s.arabic)).slice(0, 3).join('، ');
    const head = [
      data.of ? el('p', { className: 'muted small' }, el('bdi', { textContent: data.word }), ` · ${t('formOf')} `, el('bdi', { textContent: data.of })) : null,
      data.easy ? el('p', { className: 'dict-easy', dir: 'ltr', textContent: data.easy }) : null,
      meaning ? veil(meaning, open, 'dict-arabic') : null,
      data.ipa ? el('p', { className: 'muted dict-ipa', dir: 'ltr', textContent: data.ipa }) : null
    ];
    const block = (entry, senses) => {
      // "more effective" and "most effective" are the rule, not something to learn.
      const forms = FORMS.filter((name) => entry.forms[name] && !/^(more|most) /.test(entry.forms[name]));
      return el('div', { className: 'dict-block' },
        el('h4', {}, POS[entry.pos] ? t(POS[entry.pos]) : el('bdi', { textContent: entry.pos })),
        forms.length ? el('p', { className: 'dict-forms' }, forms.map((name) => el('span', {},
          el('small', { textContent: t(`form_${name}`) }), ' ', el('bdi', { dir: 'ltr', textContent: entry.forms[name] })))) : null,
        el('ol', { className: 'dict-senses', dir: 'ltr' }, senses.map((sense) => el('li', {},
          el('p', { textContent: sense.definition }),
          sense.example ? el('p', { className: 'dict-example', textContent: sense.example }) : null,
          sense.synonyms.length ? el('p', { className: 'dict-near' }, el('small', { textContent: '≈ ' }), sense.synonyms.join(', ')) : null,
          sense.antonyms.length ? el('p', { className: 'dict-near' }, el('small', { textContent: '≠ ' }), sense.antonyms.join(', ')) : null))));
    };
    // Two meanings answer most questions; a long entry would push everything else out of sight.
    const [first] = data.entries;
    const entries = first ? block(first, first.senses.slice(0, 2)) : null;
    const others = first ? [
      first.senses.length > 2 ? block(first, first.senses.slice(2)) : null,
      ...data.entries.slice(1).map((entry) => block(entry, entry.senses))
    ].filter(Boolean) : [];
    const more = others.length ? el('details', { className: 'dict-more' }, el('summary', { textContent: t('allMeanings') }), others) : null;
    const word = data.of || data.word;
    return el('div', { className: 'dict' }, head, entries, more, chunkList(word),
      !data.entries.length && !data.easy ? el('p', { className: 'muted', textContent: t('noEntry') }) : null,
      data.entries.length ? el('p', { className: 'dict-source' },
        el('a', { href: `https://en.wiktionary.org/wiki/${encodeURIComponent(word)}`, target: '_blank', rel: 'noopener', textContent: 'Wiktionary' }), ' · CC BY-SA 4.0') : null);
  }

  // The level of a word as a small coloured mark; nothing for a word no list has.
  function levelTag(level) {
    const name = typeof level === 'number' ? WT.subs.LEVELS[level - 1] : level;
    return name ? el('i', { className: 'lv', 'data-level': name, dir: 'ltr', textContent: name }) : null;
  }

  Object.assign(WT, { veil, wordInfo, levelTag, chunksWith });
})();
