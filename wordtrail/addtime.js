// "Add time": English done away from YouTube (which counts by itself), written in by hand or measured
// with a timer that keeps going while the page is closed.
import * as store from './words.js';
import { atNoon, dateText, minutesOf } from './history.js';
import { webAddress, originsFor, readLink } from './link.js';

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
  // "Another day" starts two days back: today and yesterday have chips of their own.
  const picker = el('input', { type: 'date', max: store.today(), value: pick.other || store.today(atNoon(new Date(), -2)), 'aria-label': t('scOtherDay'), hidden: pick.date !== 'other' });
  // The calendar opens from a press on the box itself. Opened the moment the box appears, before it has a
  // place on the page, Chrome puts the calendar in the corner of the screen.
  picker.addEventListener('click', () => { try { picker.showPicker?.(); } catch { /* already open */ } });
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
      if (value === 'other') { pick.other ||= picker.value; other.textContent = label(); picker.focus(); }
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
// How much of a linked song or video, as a share of the whole: a quarter, all of it, three times over.
const SHARES = [0.25, 0.5, 1, 2, 3, 5, 10];
const shareName = (share) => (share === 0.25 ? t('atQuarter') : share === 0.5 ? t('atHalf') : share === 1 ? t('atAll') : `${share}×`);
const button = (text, onclick, kind = '') => el('button', { type: 'button', className: `btn ${kind}`, textContent: text, onclick });
const two = (n) => String(n).padStart(2, '0');
const clock = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${two(Math.floor(s / 60) % 60)}:${two(s % 60)}`;
};
const span = (seconds) => `${seconds >= 3600 ? `${Math.floor(seconds / 3600)}:` : ''}${seconds >= 3600 ? two(Math.floor(seconds / 60) % 60) : Math.floor(seconds / 60)}:${two(seconds % 60)}`;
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
  let link = null; // what was read from the pasted address
  let typed = ''; // the address as it stands in its box
  let share = 0; // how much of the linked thing; 0 when the minutes are typed instead
  let reads = 0;

  const body = el('div', {});
  const dialog = el('div', { className: 'add', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'add-title', tabIndex: -1 },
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
    const minutes = el('input', { type: 'number', min: 1, max: 600, inputMode: 'numeric', 'aria-label': t('atMinutes'), value: timer ? String(Math.min(600, timerMinutes(timer))) : '' });
    const quick = [15, 30, 45, 60].map((n) => el('button', { type: 'button', textContent: t('minShort', { n }), 'data-minutes': n, onclick: () => { minutes.value = n; check(); } }));
    const shares = SHARES.map((value) => el('button', { type: 'button', textContent: shareName(value), 'data-share': value, onclick: () => { share = value; minutes.value = ''; check(); } }));
    const kinds = store.KINDS.map((id) => el('button', {
      type: 'button', 'data-kind': id, 'aria-pressed': String(kind === id),
      onclick: () => { kind = id; kinds.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.kind === id))); }
    }, icon(KIND_ICONS[id]), kindName(id)));
    const name = el('input', { type: 'text', className: 'what', maxLength: 100, dir: 'auto', 'aria-label': t('atName'), placeholder: t('atName') });
    const add = el('button', { type: 'submit', className: 'btn primary big', textContent: t('atAdd') });
    const wrong = el('p', { className: 'error', role: 'alert' });
    // Seconds: the linked length times the share of it, or else the minutes typed.
    const amount = () => (share && link?.seconds ? Math.round(link.seconds * share) : Math.round(Number(minutes.value)) * 60);

    const address = el('input', { type: 'url', inputMode: 'url', dir: 'ltr', maxLength: 500, value: typed, 'aria-label': t('atLink'), placeholder: t('atLinkHere') });
    const get = button(t('atGet'), read, 'small');
    const status = el('small', { className: 'muted', role: 'status', textContent: t('atLinkHint') });
    const found = el('div', { className: 'found' });
    const howName = el('span');
    const howPicks = el('div', { className: 'picks time' });
    const counts = el('small', { className: 'muted', role: 'status' });
    const how = el('div', { className: 'group', role: 'group' }, howName, howPicks, counts);

    function check() {
      add.disabled = !(amount() >= 1 && amount() <= 36000);
      add.textContent = add.disabled ? t('atAdd') : t('atAddN', { n: minutesOf(amount()) }); // says what it will do
      quick.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.minutes) === Number(minutes.value))));
      shares.forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.share) === share)));
      counts.textContent = share && link?.seconds ? t('atCounts', { t: span(amount()) }) : '';
    }
    // The picture and name of what was linked, and the question that fits it.
    function show() {
      found.hidden = !link;
      if (link) {
        const picture = link.picture ? el('img', { src: link.picture, alt: '' }) : null;
        picture?.addEventListener('error', () => picture.remove());
        found.replaceChildren(...[picture, el('div', {},
          el('strong', { dir: 'auto', textContent: link.title }),
          el('small', { className: 'muted', textContent: link.seconds ? t('atLength', { t: span(link.seconds) }) : t('atNoLength') }))].filter(Boolean));
      }
      const long = Boolean(link?.seconds);
      howName.textContent = t(long ? 'atHowMuch' : 'atLong');
      how.setAttribute('aria-label', howName.textContent);
      howPicks.replaceChildren(...(long ? shares : quick), minutes);
      howPicks.classList.toggle('shares', long);
      minutes.placeholder = t(long ? 'atOrMinutes' : 'atMinutes');
      check();
    }

    async function read() {
      const url = webAddress(address.value);
      if (!url) { status.textContent = t('atBadLink'); return; }
      const asked = ++reads;
      const origins = originsFor(url);
      get.disabled = true;
      try {
        // The first thing waited for: the browser only asks while the press is still fresh.
        if (origins.length && !(await chrome.permissions.request({ origins }))) { status.textContent = t('atDenied'); return; }
        status.textContent = t('atGetting');
        const got = await readLink(url);
        if (asked !== reads) return; // another address has been typed meanwhile
        link = got;
        share = link.seconds && !minutes.value ? 1 : 0; // a timer's minutes, or typed ones, stand
        status.textContent = '';
        if (address.isConnected) show(); else if (back.isConnected) paint();
      } catch (e) {
        console.warn(e);
        if (asked === reads) status.textContent = t('atNoRead');
      } finally {
        get.disabled = false;
      }
    }

    address.addEventListener('input', () => {
      typed = address.value;
      reads++;
      status.textContent = t('atLinkHint');
      if (link) { link = null; share = 0; show(); }
    });
    address.addEventListener('keydown', (event) => {
      if (event.key !== 'Enter') return;
      event.preventDefault(); // Enter here fetches; it does not add
      read();
    });
    minutes.addEventListener('input', () => { share = 0; check(); });
    show();

    async function submit(event) {
      event.preventDefault();
      if (add.disabled) return;
      add.disabled = true;
      const date = dayOf(pick);
      const seconds = amount();
      let key;
      try {
        if (!(await stillThere())) return;
        key = await send({ type: 'addTime', date, seconds, kind, title: name.value.trim() || link?.title || '', url: link?.url || webAddress(address.value)?.href, poster: link?.picture });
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
      say(el('span', { textContent: t('atAdded', { n: minutesOf(seconds) }) }), el('a', { href: `#history/${date}`, textContent: t('scSeeDay') }), undo);
    }

    return el('form', { onsubmit: submit, noValidate: true },
      timer ? el('p', { className: 'stopped', role: 'status', textContent: t('atStopped') }) : null,
      group(t('atWhat'), el('div', { className: 'picks kinds' }, kinds), name),
      group(t('atLink'), el('div', { className: 'linked' }, address, get), status, found),
      how,
      group(t('atWhen'), dateChips(pick)),
      wrong,
      el('div', { className: 'row end' }, add,
        timer ? button(t('atDiscard'), () => keepTimer(null), 'quiet') : button(t('atStart'), () => keepTimer({ startedAt: Date.now() }), 'quiet')));
  }

  function paint() {
    clearInterval(ticking);
    const counting = timer && !timer.stoppedAt;
    body.replaceChildren(counting ? running() : form());
    // The dialog itself takes the focus: no box is ringed before anything is chosen.
    (counting ? body.querySelector('.btn.primary') : dialog).focus({ preventScroll: true });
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
    if (document.activeElement === edge || document.activeElement === dialog || !dialog.contains(document.activeElement)) {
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
