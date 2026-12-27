// Exercises made from the video being watched.
(() => {
  const WT = globalThis.WT;
  const { el, send, app, subs, t } = WT;
  const { state } = app;

  let box = null;
  let recognition = null;
  let session = 0; // answers that arrive after the learner moved on are dropped

  const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });
  const shuffle = (list) => list.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
  const transcript = () => state.lines.map((l) => l.text).join('\n');
  const startIndex = () => {
    const index = state.index >= 0 ? state.index : subs.lineAt(state.lines, app.video()?.currentTime || 0);
    return Math.max(0, index);
  };

  function stopSpeech() {
    recognition?.abort();
    recognition = null;
  }

  function leave() {
    session++;
    stopSpeech();
    if (state.hideText) app.setHideText(false);
  }

  function screen(title, ...content) {
    box.replaceChildren(
      el('div', { className: 'ex-head' }, button(t('back'), menu), el('h3', { textContent: title })),
      ...content);
  }

  function menu() {
    leave();
    const item = (key, help, run) => el('button', {
      type: 'button', className: 'choice',
      onclick: () => (state.lines.length ? run() : screen(t(key), el('p', { className: 'muted', textContent: t('needLines') })))
    }, el('strong', { textContent: t(key) }), el('span', { textContent: t(help) }));
    box.replaceChildren(el('div', { className: 'choices' },
      item('fill', 'fillHelp', () => fill()),
      item('dictation', 'dictationHelp', () => dictation(startIndex())),
      item('shadow', 'shadowHelp', () => shadow(startIndex())),
      item('check', 'checkHelp', comprehension),
      item('summary', 'summaryHelp', summary)));
  }

  const askLine = (line) => WT.ask.button(() => ({ kind: 'line', text: line.text, ...WT.ask.around(line) }), { label: true, className: 'btn', before: () => app.video()?.pause() });

  function marked(result) {
    return el('div', { className: 'compare', dir: 'ltr' },
      el('p', { className: 'score', dir: 'auto', textContent: t('score', { a: result.hits, b: result.total }) }),
      el('p', {}, result.marked.flatMap(({ word, hit }) => [el('span', { className: hit ? 'hit' : 'miss', textContent: word }), ' '])));
  }

  function dictation(index) {
    leave();
    app.setHideText(true);
    const line = state.lines[index];
    const play = () => app.playLine(state.lines.indexOf(line), { stop: true });
    const input = el('textarea', { rows: 3, dir: 'ltr', placeholder: t('typeHere'), spellcheck: false });
    const out = el('div');
    const check = () => out.replaceChildren(marked(subs.compare(line.text, input.value)), el('p', { dir: 'ltr', textContent: line.text }));
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); check(); } });
    screen(t('dictation'), input,
      el('div', { className: 'row' }, button(t('play'), play), button(t('submit'), check, 'primary'),
        button(t('nextLine'), () => dictation(Math.min(index + 1, state.lines.length - 1))), askLine(line)),
      out);
    play();
    input.focus();
  }

  function shadow(index) {
    leave();
    const line = state.lines[index];
    const out = el('div');
    const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    const record = () => {
      stopSpeech();
      app.video()?.pause();
      if (!Recognition) return out.replaceChildren(el('p', { className: 'error', textContent: t('noSpeech') }));
      const id = session;
      recognition = new Recognition();
      recognition.lang = 'en-US';
      recognition.onresult = (event) => {
        if (id !== session) return;
        const heard = [...event.results].map((r) => r[0].transcript).join(' ');
        out.replaceChildren(marked(subs.compare(line.text, heard)), el('p', { className: 'muted', dir: 'auto', textContent: t('heard', { t: heard }) }));
      };
      recognition.onerror = () => { if (id === session) out.replaceChildren(el('p', { className: 'error', textContent: t('noSpeech') })); };
      out.replaceChildren(el('p', { className: 'muted', textContent: t('listening') }));
      recognition.start();
    };
    screen(t('shadow'),
      el('p', { className: 'quote', dir: 'ltr', textContent: line.text }),
      el('div', { className: 'row' }, button(t('play'), () => app.playLine(state.lines.indexOf(line), { stop: true })),
        button(t('record'), record, 'primary'), button(t('nextLine'), () => shadow(Math.min(index + 1, state.lines.length - 1))), askLine(line)),
      out, el('p', { className: 'muted small', textContent: t('speechNote') }));
  }

  // A gap in a real sentence from the video; the wrong choices are other words from the same video.
  function fillQuestions() {
    const targets = (text) => subs.wordsIn(text).filter((w) => w.length > 3 && !subs.isCommon(w) && !w.includes("'"));
    let pool = [...new Set(state.lines.flatMap((l) => targets(l.text)))];
    if (pool.length < 4) pool = [...new Set(state.lines.flatMap((l) => subs.wordsIn(l.text)).filter((w) => w.length > 3))];
    if (pool.length < 4) return [];
    return shuffle(state.lines.filter((l) => targets(l.text).length)).slice(0, 5).map((line) => {
      const answer = shuffle(targets(line.text))[0];
      const options = shuffle([answer, ...shuffle(pool.filter((w) => w !== answer)).slice(0, 3)]);
      const gap = line.text.split(subs.WORD).map((part) => (subs.normalize(part) === answer ? '_____' : part)).join('');
      return { question: gap, options, answer: options.indexOf(answer), line };
    });
  }

  function quiz(title, questions, number = 0, score = 0) {
    if (number >= questions.length) {
      return screen(title, el('p', { className: 'score', textContent: t('result', { a: score, b: questions.length }) }),
        button(t('again'), () => (questions[0].line ? fill() : comprehension()), 'primary'));
    }
    const q = questions[number];
    const feedback = el('p', { dir: 'auto' });
    const next = button(t('nextLine'), () => quiz(title, questions, number + 1, score), 'primary');
    next.hidden = true;
    const options = q.options.map((text, i) => el('button', {
      type: 'button', className: 'option', dir: 'auto', textContent: text,
      onclick: () => {
        const right = i === q.answer;
        if (right) score++;
        options.forEach((o, n) => { o.disabled = true; o.classList.toggle('right', n === q.answer); });
        options[i].classList.toggle('wrong', !right);
        feedback.textContent = right ? t('correct') : t('wrong', { a: q.options[q.answer] });
        next.hidden = false;
      }
    }));
    screen(`${title}  ${number + 1}/${questions.length}`,
      el('p', { className: 'quote', dir: 'auto', textContent: q.question }),
      q.line ? button(t('play'), () => app.playLine(state.lines.indexOf(q.line), { stop: true })) : '',
      el('div', { className: 'options' }, options), feedback, next,
      WT.ask.button(() => ({ kind: 'quiz', text: [q.question, ...q.options.map((o) => `- ${o}`)].join('\n'), video: WT.ask.videoName() }), { label: true, before: () => app.video()?.pause() }));
  }

  function fill() {
    leave();
    app.setHideText(true);
    const questions = fillQuestions();
    if (!questions.length) return screen(t('fill'), el('p', { className: 'muted', textContent: t('needLines') }));
    quiz(t('fill'), questions);
  }

  async function ask(title, type, show) {
    leave();
    if (!state.ai) {
      return screen(title, el('p', { className: 'muted', textContent: t('needKey') }),
        button(t('addKey'), () => send({ type: 'openApp', page: 'settings' }), 'primary'));
    }
    const id = session;
    screen(title, el('p', { className: 'muted', textContent: t('thinking') }));
    try {
      const data = await send({ type, transcript: transcript() });
      if (id === session) show(data);
    } catch (e) {
      if (id === session) screen(title, el('p', { className: 'error', dir: 'auto', textContent: e.message }));
    }
  }

  const comprehension = () => ask(t('check'), 'comprehension', (questions) => quiz(t('check'), questions));
  const summary = () => ask(t('summary'), 'summary', (text) => screen(t('summary'), el('p', { className: 'prose', dir: 'auto', textContent: text })));

  WT.practice = {
    render(container) { box = container; menu(); },
    leave
  };
})();
