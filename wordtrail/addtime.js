// "Add time": English done away from YouTube (which counts by itself), written in by hand or measured
// with a timer that keeps going while the page is closed.
import * as store from './words.js';
import { atNoon, dateText } from './history.js';

const WT = globalThis.WT;
const { el, t, send, icon, iconButton } = WT;

export const KIND_ICONS = { listening: 'sound', reading: 'book', speaking: 'ask', writing: 'pen', course: 'school', other: 'plus' };
export const kindName = (kind) => t(`at_${kind}`);
export const timerMinutes = (timer, now = Date.now()) => Math.max(1, Math.round(((timer.stoppedAt || now) - timer.startedAt) / 60000));

// ---- which day: today, yesterday, or one picked from the calendar ----

const yesterday = () => store.today(atNoon(new Date(), -1));
// `pick` is { date: 'today' | 'yesterday' | 'other', other: 'YYYY-MM-DD' }.
export const dayOf = (pick) => (pick.date === 'today' ? store.today() : pick.date === 'yesterday' ? yesterday() : pick.other || store.today());

export function dateChips(pick) {
  const label = () => (pick.date === 'other' && pick.other ? dateText(atNoon(new Date(`${pick.other}T12:00`)), { day: 'numeric', month: 'short' }) : t('scOtherDay'));
  const picker = el('input', { type: 'date', max: store.today(), value: pick.other || store.today(), 'aria-label': t('scOtherDay'), hidden: pick.date !== 'other' });
  picker.addEventListener('change', () => {
    if (!picker.value || picker.value > store.today()) picker.value = store.today();
    pick.other = picker.value;
    other.textContent = label();
  });
  const chips = [['today', t('scToday')], ['yesterday', t('scYesterday')], ['other', label()]].map(([value, text]) => el('button', {
    type: 'button', textContent: text, 'data-date': value, 'aria-pressed': String(pick.date === value),
    onclick: () => {
      pick.date = value;
      chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.date === value)));
      picker.hidden = value !== 'other';
      if (value === 'other') { pick.other ||= picker.value; other.textContent = label(); picker.showPicker?.(); }
    }
  }));
  const other = chips[2];
  return el('div', { className: 'when' }, el('div', { className: 'seg' }, chips), picker);
}

// ---- what was just added, with a way back ----

let note = null;
function say(...content) {
  note?.remove();
  const mine = el('div', { className: 'toast added', role: 'status' }, ...content);
  note = mine;
  document.body.append(mine);
  requestAnimationFrame(() => mine.classList.add('show'));
  setTimeout(() => mine.remove(), 8000);
}

// ---- the dialog ----

let lastKind = 'listening';
const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });
const two = (n) => String(n).padStart(2, '0');
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
const hour = (time) => new Date(time).toLocaleTimeString(WT.lang() === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', { hour: 'numeric', minute: '2-digit' });

// `day` (YYYY-MM-DD) is the day being looked at, if the dialog was opened from one.
export async function openAddTime(day) {
  if (document.querySelector('.add-back')) return;
  let timer = await store.timer();
  if (document.querySelector('.add-back')) return;
  note?.remove(); // the last message has been read
  const before = document.activeElement;
  const pick = { date: 'today', other: '' };
  const aim = (key) => Object.assign(pick, key === store.today() ? { date: 'today' } : key === yesterday() ? { date: 'yesterday' } : { date: 'other', other: key });
  if (timer?.stoppedAt) aim(store.today(new Date(timer.startedAt)));
  else if (day && day < store.today()) aim(day);
  let kind = lastKind;
  let ticking = 0;

  const body = el('div', {});
  const dialog = el('div', { className: 'add', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'add-title' },
    el('header', {}, el('h2', { id: 'add-title', textContent: t('addTime') }), iconButton('close', t('close'), () => close())),
    el('p', { className: 'muted small', textContent: t('atHint') }),
    body);
  const back = el('div', { className: 'share-back add-back' }, dialog);

  const group = (label, ...content) => el('div', { className: 'group', role: 'group', 'aria-label': label }, el('span', { textContent: label }), ...content);
  const keepTimer = async (next) => { timer = next; await store.setTimer(next); paint(); };
  // Another tab may have added it or thrown it away since this dialog was drawn.
  const stillThere = async () => {
    const stored = await store.timer();
    if (!timer || stored?.startedAt === timer.startedAt) return true;
    timer = stored;
    paint();
    return false;
  };

  function running() {
    const passed = el('strong', { className: 'clock', dir: 'ltr', textContent: clock(Date.now() - timer.startedAt) });
    ticking = setInterval(() => { passed.textContent = clock(Date.now() - timer.startedAt); }, 1000);
    return el('div', { className: 'running' },
      el('span', { className: 'muted', textContent: `${t('atRunning')} · ${t('atSince', { t: hour(timer.startedAt) })}` }),
      passed,
      el('div', { className: 'row end' },
        button(t('atStop'), async () => { if (!(await stillThere())) return; aim(store.today(new Date(timer.startedAt))); keepTimer({ ...timer, stoppedAt: Date.now() }); }, 'primary big'),
        button(t('atDiscard'), () => keepTimer(null), 'quiet')));
  }

  function form() {
    const minutes = el('input', { type: 'number', min: 1, max: 600, inputMode: 'numeric', 'aria-label': t('atLong'), placeholder: t('atMinutes'), value: timer ? String(Math.min(600, timerMinutes(timer))) : '' });
    const quick = [15, 30, 45, 60].map((n) => el('button', { type: 'button', textContent: t('minShort', { n }), 'data-minutes': n, onclick: () => { minutes.value = n; check(); } }));
    const kinds = store.KINDS.map((id) => el('button', {
      type: 'button', 'data-kind': id, 'aria-pressed': String(kind === id),
      onclick: () => { kind = id; kinds.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === id))); }
    }, icon(KIND_ICONS[id]), kindName(id)));
    const name = el('input', { type: 'text', className: 'what', maxLength: 100, dir: 'auto', 'aria-label': t('atName'), placeholder: t('atName') });
    const add = el('button', { type: 'submit', className: 'btn primary big', textContent: t('atAdd') });
    const wrong = el('p', { className: 'error', role: 'alert' });
    const amount = () => Math.round(Number(minutes.value));
    function check() {
      add.disabled = !(amount() >= 1 && amount() <= 600);
      quick.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.minutes) === amount())));
    }
    minutes.addEventListener('input', check);
    check();

    async function submit(event) {
      event.preventDefault();
      if (add.disabled) return;
      add.disabled = true;
      const date = dayOf(pick);
      const n = amount();
      let key;
      try {
        if (!(await stillThere())) return;
        key = await send({ type: 'addTime', date, minutes: n, kind, title: name.value.trim() });
        if (timer) await store.setTimer(null);
      } catch (e) {
        wrong.textContent = e.message;
        check();
        return;
      }
      lastKind = kind;
      close();
      const undo = button(t('scUndo'), async () => {
        undo.disabled = true;
        try {
          await send({ type: 'forgetVideo', date, video: key });
          note?.remove();
        } catch (e) {
          undo.disabled = false;
          undo.textContent = `${t('error')} ${e.message}`;
        }
      }, 'small');
      say(el('span', { textContent: t('atAdded', { n }) }), el('a', { href: `#history/${date}`, textContent: t('scSeeDay') }), undo);
    }

    return el('form', { onsubmit: submit, noValidate: true },
      timer ? el('p', { className: 'stopped', role: 'status', textContent: t('atStopped') }) : null,
      group(t('atWhat'), el('div', { className: 'picks kinds' }, kinds), name),
      group(t('atLong'), el('div', { className: 'picks' }, quick, minutes)),
      group(t('atWhen'), dateChips(pick)),
      wrong,
      el('div', { className: 'row end' }, add,
        timer ? button(t('atDiscard'), () => keepTimer(null), 'quiet') : button(t('atStart'), () => keepTimer({ startedAt: Date.now() }), 'quiet')));
  }

  function paint() {
    clearInterval(ticking);
    const counting = timer && !timer.stoppedAt;
    body.replaceChildren(counting ? running() : form());
    body.querySelector(counting ? '.btn.primary' : 'input[type="number"]')?.focus({ preventScroll: true });
  }

  function close() {
    clearInterval(ticking);
    back.remove();
    document.removeEventListener('keydown', onKey, true);
    removeEventListener('hashchange', close);
    before?.focus?.();
  }
  function onKey(event) {
    if (event.key === 'Escape') { event.preventDefault(); close(); return; }
    if (event.key !== 'Tab') return;
    // Focus stays inside the dialog while it is open.
    const stops = [...dialog.querySelectorAll('button, input')].filter((x) => !x.disabled && x.offsetParent);
    const edge = event.shiftKey ? stops[0] : stops.at(-1);
    if (document.activeElement === edge || !dialog.contains(document.activeElement)) {
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0]).focus();
    }
  }

  back.addEventListener('pointerdown', (event) => { if (event.target === back) close(); });
  document.addEventListener('keydown', onKey, true);
  addEventListener('hashchange', close);
  document.body.append(back);
  paint();
}
