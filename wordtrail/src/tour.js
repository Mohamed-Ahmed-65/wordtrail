// A guided look around: each step lights one thing up and says what it is for. Used over the app's pages and
// over the video; it is always the learner's to skip.
(() => {
  const WT = globalThis.WT;
  const { el, t } = WT;

  let current = null;

  // Where the thing is, if it is on the screen at all.
  const spot = (target) => {
    const node = target?.();
    const rect = node?.isConnected ? node.getBoundingClientRect() : null;
    return rect && rect.width > 4 && rect.height > 4 && rect.top < innerHeight && rect.bottom > 0 && rect.left < innerWidth && rect.right > 0 ? rect : null;
  };

  // steps: [{ target?: () => node, side?: beside it first, title, text, next?: the button's words, extra?: () => node }]
  function tour(steps, { dark = false, onEnd } = {}) {
    current?.end(false);
    if (!steps.length) return null;
    const { host, root } = WT.shadow('wordtrail-tour', 'tour');
    host.classList.toggle('dark', dark);
    const before = document.activeElement;
    let at = 0;

    const button = (text, onclick, kind) => el('button', { type: 'button', className: kind, textContent: text, onclick });
    const ring = el('div', { className: 'ring none' });
    const title = el('h2', { id: 'title' });
    const text = el('p', { id: 'text' });
    const extra = el('div', { className: 'extra' });
    const count = el('small', { dir: 'ltr' });
    const back = button(t('tourBack'), () => go(at - 1), 'quiet back');
    const skip = button(t('tourSkip'), () => end(false), 'quiet skip');
    const next = button('', () => (at === steps.length - 1 ? end(true) : go(at + 1)), 'primary next');
    const card = el('div', { className: 'step', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'title', 'aria-describedby': 'text' },
      title, text, extra, el('footer', {}, count, skip, back, next));
    card.dir = WT.dir();
    root.append(el('div', { className: 'tour' }, ring, card));
    (document.fullscreenElement || document.body).append(host);

    function place() {
      const step = steps[at];
      const rect = spot(step.target);
      ring.classList.toggle('none', !rect);
      Object.assign(ring.style, rect
        ? { left: `${rect.left - 6}px`, top: `${rect.top - 6}px`, width: `${rect.width + 12}px`, height: `${rect.height + 12}px` }
        : { left: '50%', top: '50%', width: '0px', height: '0px' });
      const w = card.offsetWidth, h = card.offsetHeight, gap = 20;
      const x = (left) => Math.max(12, Math.min(innerWidth - w - 12, left));
      const y = (top) => Math.max(12, Math.min(innerHeight - h - 12, top));
      let to = null;
      if (rect) {
        const middle = x(rect.left + rect.width / 2 - w / 2), level = y(rect.top + rect.height / 2 - h / 2);
        const below = rect.bottom + gap + h <= innerHeight - 12 && [middle, rect.bottom + gap];
        const above = rect.top - gap - h >= 12 && [middle, rect.top - gap - h];
        const right = rect.right + gap + w <= innerWidth - 12 && [rect.right + gap, level];
        const left = rect.left - gap - w >= 12 && [rect.left - gap - w, level];
        to = (step.side ? [right, left, below, above] : [above, below, left, right]).find(Boolean);
      }
      to ||= [x((innerWidth - w) / 2), y((innerHeight - h) / 2)];
      card.style.left = `${to[0]}px`;
      card.style.top = `${to[1]}px`;
    }

    function go(index) {
      at = Math.max(0, Math.min(steps.length - 1, index));
      const step = steps[at];
      title.textContent = step.title;
      text.textContent = step.text;
      extra.replaceChildren(...(step.extra ? [step.extra()] : []));
      count.textContent = `${at + 1} / ${steps.length}`;
      back.hidden = at === 0;
      skip.hidden = at === steps.length - 1;
      next.textContent = step.next || t(at === steps.length - 1 ? 'tourDone' : 'tourNext');
      card.dataset.step = at;
      place();
      next.focus({ preventScroll: true });
    }

    function end(done) {
      if (current?.end !== end) return;
      current = null;
      clearInterval(watching);
      removeEventListener('resize', place);
      for (const type of KEY_EVENTS) removeEventListener(type, onKey, true);
      host.remove();
      before?.focus?.({ preventScroll: true });
      onEnd?.(done);
    }

    // While it is up the keys are its own: nothing behind it hears them.
    const KEY_EVENTS = ['keydown', 'keyup', 'keypress'];
    function onKey(event) {
      event.stopImmediatePropagation();
      if (event.type !== 'keydown') return;
      if (event.code === 'Escape') { event.preventDefault(); end(false); return; }
      const ours = root.activeElement;
      if (event.code === 'ArrowRight' || event.code === 'ArrowLeft') {
        event.preventDefault();
        go(at + ((event.code === 'ArrowRight') === (WT.dir() === 'ltr') ? 1 : -1));
      } else if (event.code === 'Tab') {
        event.preventDefault();
        const stops = [...card.querySelectorAll('button, a')].filter((node) => !node.hidden);
        stops[(stops.indexOf(ours) + (event.shiftKey ? -1 : 1) + stops.length) % stops.length].focus();
      } else if ((event.code === 'Enter' || event.code === 'Space') && !ours) {
        event.preventDefault();
        next.click();
      }
    }

    for (const type of KEY_EVENTS) addEventListener(type, onKey, true);
    addEventListener('resize', place);
    const watching = setInterval(place, 300); // a player resizes and a page scrolls under it
    current = { end };
    go(0);
    // The first placing is a jump; the ones after it glide.
    requestAnimationFrame(() => { place(); requestAnimationFrame(() => card.parentElement.classList.add('glide')); });
    return current;
  }

  Object.assign(WT, { tour, touring: () => Boolean(current) });
})();
