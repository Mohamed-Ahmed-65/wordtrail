// "Copy for Claude": puts a ready question on the clipboard, with what is on screen and the learner's
// level, to paste into the Claude app. Nothing is sent anywhere from here.
(() => {
  const WT = globalThis.WT;
  const { el, icon, t } = WT;
  let learner = { level: 'A2', target: 'B2', help: '' };
  const setLearner = (prefs) => { learner = prefs; };

  // The lines around the one meant, and the video's name, so a sentence is never read on its own.
  function around(line) {
    const lines = WT.app?.state.lines || [];
    const at = lines.indexOf(line);
    const from = Math.max(0, at - 2);
    return {
      sentence: line.text,
      around: at < 0 ? '' : lines.slice(from, at + 3).map((l, i) => `${from + i === at ? '>' : ' '} ${l.text}`).join('\n'),
      video: videoName()
    };
  }
  const videoName = () => (WT.site ? WT.site.title() : document.title.replace(/^\(\d+\)\s*/, '').replace(/ - YouTube$/, ''));

  // kind: word, line, video, quiz, text (something the learner wrote) or free (their own question).
  function question({ kind, word, text, sentence, around: context, video, words }) {
    const explain = t(learner.help === 'en' ? 'askInEnglish' : 'askInArabic');
    const source = video ? t('askVideo', { w: video }) : '';
    const where = context ? `${t('askAround')}\n${context}` : sentence && sentence !== (word || text) ? `${t('askSentence')} ${sentence}` : '';
    const me = t('askMe', { l: learner.level, g: learner.target });
    const parts = {
      word: () => [t('askWordQ', { w: word }), where, source, t('askWordDo'), explain],
      line: () => [t('askLineQ', { w: text }), where, source, t('askLineDo'), explain],
      video: () => [t('askVideoDo'), source, text, explain],
      quiz: () => [t('askQuizDo'), text, where, source, explain],
      text: () => [t('askTextDo'), text, explain],
      free: () => [words?.length ? t('askWords', { w: words.join(', ') }) : '', explain, t('askFree')]
    }[kind]();
    return [me, ...parts].filter(Boolean).join('\n\n');
  }

  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // some pages refuse the clipboard API; the old way still works from a click
      const area = el('textarea', { value: text });
      area.style.cssText = 'position:fixed;opacity:0';
      document.body.append(area);
      area.select();
      const done = document.execCommand('copy');
      area.remove();
      return done;
    }
  }

  let note = null;
  let hide = 0;
  function toast(text) {
    note ||= el('div', { id: 'wordtrail-note', role: 'status' });
    note.style.cssText = 'position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2147483647;padding:10px 18px;border-radius:999px;background:#141414;color:#fff;font:600 14px/1.5 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35);pointer-events:none;white-space:nowrap';
    note.dir = WT.dir();
    note.textContent = text;
    (document.fullscreenElement || document.body).append(note);
    clearTimeout(hide);
    hide = setTimeout(() => note.remove(), 3000);
  }

  // `get` returns what to ask about (or nothing, with `empty` said instead). `label` adds the words to the icon.
  function button(get, { label = false, className = label ? 'btn' : 'ib', before, empty } = {}) {
    const node = el('button', { type: 'button', className: `${className} ask`, title: t('ask'), 'aria-label': t('ask') },
      icon('ask'), label ? el('span', { textContent: t('ask') }) : null);
    node.addEventListener('click', async (event) => {
      event.stopPropagation();
      before?.();
      const about = await get();
      if (!about) return toast(t(empty));
      const done = await copy(question(about));
      WT.found('ai');
      toast(t(done ? 'asked' : 'askFailed'));
      if (!done) return;
      node.firstChild.replaceWith(icon('check'));
      setTimeout(() => node.firstChild.replaceWith(icon('ask')), 1600);
    });
    return node;
  }

  WT.ask = { button, around, videoName, question, setLearner };
})();
