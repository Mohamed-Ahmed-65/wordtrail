// Videos that are not YouTube's, in headless Chromium: a film file on the player page, and the button that
// switches WordTrail on for another page. Needs ffmpeg. node tests/films.mjs [extension folder] [screenshots folder]
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const source = process.argv[2] || fileURLToPath(new URL('../wordtrail', import.meta.url));
const shots = process.argv[3] || mkdtempSync(join(tmpdir(), 'wordtrail-shots-'));
console.log('screenshots:', shots);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const work = mkdtempSync(join(tmpdir(), 'wt-films-'));

// ---- a film: bursts of "voice" at known moments, over noise ----

const SAID = ['The fragrant bread smells wonderful.', 'Customers queue outside before sunrise.', 'Her secret ingredient is patience.', 'Come and taste the difference yourself.', 'I have never seen anything like this.'];
let seed = 11;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const cues = [];
for (let at = 3; at < 120;) { const long = 1 + random() * 2.5; cues.push({ start: at, end: at + long, text: SAID[cues.length % SAID.length] }); at += long + 0.3 + random() * 4; }
const RATE = 16000;
const seconds = Math.ceil(cues[cues.length - 1].end) + 4;
const wav = Buffer.alloc(44 + seconds * RATE * 2);
wav.write('RIFF'); wav.writeUInt32LE(wav.length - 8, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(RATE, 24); wav.writeUInt32LE(RATE * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(wav.length - 44, 40);
for (let i = 0; i < seconds * RATE; i++) {
  const t = i / RATE;
  const voice = cues.some((c) => t >= c.start && t < c.end) ? Math.sin(2 * Math.PI * 640 * t) * (0.6 + 0.4 * Math.sin(2 * Math.PI * 4 * t)) * 9000 : 0;
  wav.writeInt16LE(Math.round(voice + (random() - 0.5) * 1800), 44 + i * 2);
}
writeFileSync(join(work, 'voice.wav'), wav);
const movie = join(work, 'Quiet.Town.2019.1080p.WEBRip.webm');
const made = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=size=640x360:rate=12:duration=${seconds}`, '-i', join(work, 'voice.wav'),
  '-c:v', 'libvpx', '-b:v', '100k', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', '-shortest', movie], { encoding: 'utf8' });
if (made.status !== 0) throw new Error(`ffmpeg is needed for this test: ${made.error?.message || made.stderr}`);
const stamp = (x, mark) => { const ms = Math.round(x * 1000); const p = (n, w = 2) => String(n).padStart(w, '0'); return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)}${mark}${p(ms % 1000, 3)}`; };
const srt = (shift) => cues.map((c, i) => `${i + 1}\n${stamp(c.start + shift, ',')} --> ${stamp(c.end + shift, ',')}\n${c.text}\n`).join('\n');
const LATE = 6.4; // the file we hand over is this far behind the voices
const subtitles = join(work, 'Quiet.Town.2019.en.srt');
writeFileSync(subtitles, srt(LATE));
const vtt = `WEBVTT\n\n${cues.map((c) => `${stamp(c.start, '.')} --> ${stamp(c.end, '.')}\n${c.text}\n`).join('\n')}`;

// ---- two pages with that film on them: one with its own subtitle track, one without and with a strict policy ----

const film = readFileSync(movie);
const page = (title, track) => `<!DOCTYPE html><html><head><title>${title}</title></head><body><h1>Some video site</h1>
<video src="/film.webm" controls width="860" height="484">${track ? '<track kind="subtitles" srclang="en" label="English" src="/en.vtt">' : ''}</video></body></html>`;
const server = createServer((req, res) => {
  if (req.url === '/film.webm') {
    const [, a, b] = (req.headers.range || 'bytes=0-').match(/bytes=(\d*)-(\d*)/);
    const from = Number(a || 0), to = b ? Number(b) : film.length - 1;
    res.writeHead(206, { 'content-type': 'video/webm', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${film.length}`, 'content-length': to - from + 1 });
    return res.end(film.subarray(from, to + 1));
  }
  if (req.url === '/en.vtt') { res.setHeader('content-type', 'text/vtt'); return res.end(vtt); }
  if (req.url === '/strict') res.setHeader('content-security-policy', "default-src 'self'; media-src 'self'");
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(req.url === '/strict' ? page('Lesson without a track') : page('Lesson with a track', true));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

// ---- the browser ----

const ext = join(work, 'ext');
cpSync(source, ext, { recursive: true });
// A test cannot press the toolbar button, which is what grants activeTab: the copy is given this one address instead.
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')));
manifest.host_permissions.push('http://127.0.0.1/*');
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));
const popupCode = readFileSync(join(ext, 'popup.js'), 'utf8');
writeFileSync(join(ext, 'popup.js'), popupCode.replace('chrome.tabs.query({ active: true, currentWindow: true })', "chrome.tabs.query({ url: 'http://127.0.0.1/*' })"));

const chromeExe = process.env.CHROMIUM_PATH || join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1234/chrome-win64/chrome.exe');
// Tests run in silence. The computer's own voice is not muted by the flag below, so the copy under test speaks at volume 0.
writeFileSync(join(ext, 'src/ui.js'), readFileSync(join(ext, 'src/ui.js'), 'utf8').replace('speechSynthesis.speak(utterance);', 'utterance.volume = 0; speechSynthesis.speak(utterance);'));
const browser = spawn(chromeExe, ['--headless=new', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${join(work, 'profile')}`,
  `--load-extension=${ext}`, '--window-size=1360,900', '--autoplay-policy=no-user-gesture-required', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const address = await new Promise((resolve) => browser.stderr.on('data', (d) => { const m = String(d).match(/ws:\/\/\S+/); if (m) resolve(m[0]); }));
const socket = new WebSocket(address);
await new Promise((r) => socket.addEventListener('open', r));
let next = 1;
const waiting = new Map(), errors = [];
socket.addEventListener('message', (e) => {
  const m = JSON.parse(e.data);
  if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); if (m.error) w?.reject(new Error(m.error.message)); else w?.resolve(m.result); }
  else if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  else if (m.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value ?? a.description).join(' '));
});
const cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const late = setTimeout(() => reject(new Error(`CDP timeout ${method}`)), 45000);
  const id = next++;
  waiting.set(id, { resolve: (v) => { clearTimeout(late); resolve(v); }, reject: (e) => { clearTimeout(late); reject(e); } });
  socket.send(JSON.stringify({ id, method, params, sessionId }));
});
async function until(what, check, tries = 100) {
  for (let i = 0; i < tries; i++) { const value = await check(); if (value) return value; await sleep(150); }
  throw new Error(`Timed out: ${what}`);
}
const ok = (name, value) => { if (!value) throw new Error(`check failed: ${name}`); console.log('ok:', name); };

async function open(url) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await cdp('Runtime.enable', {}, sessionId); await cdp('Page.enable', {}, sessionId); await cdp('DOM.enable', {}, sessionId);
  await cdp('Page.navigate', { url }, sessionId);
  await sleep(900);
  const run = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
    if (r.exceptionDetails) throw new Error(`${r.exceptionDetails.exception?.description} in ${expression}`);
    return r.result.value;
  };
  const front = () => cdp('Page.bringToFront', {}, sessionId);
  const shot = async (name) => writeFileSync(join(shots, `${name}.png`), Buffer.from((await cdp('Page.captureScreenshot', {}, sessionId)).data, 'base64'));
  // Sees inside closed shadow roots, which the page's own scripts cannot.
  const nodes = async () => (await cdp('DOM.getFlattenedDocument', { depth: -1, pierce: true }, sessionId)).nodes;
  const find = async (test) => (await nodes()).find((n) => n.nodeType === 1 && test(Object.fromEntries((n.attributes || []).reduce((pairs, v, i, all) => (i % 2 ? pairs : [...pairs, [v, all[i + 1]]]), [])), n.nodeName));
  const middle = async (node) => { const { model } = await cdp('DOM.getBoxModel', { backendNodeId: node.backendNodeId }, sessionId); return [(model.content[0] + model.content[4]) / 2, (model.content[1] + model.content[5]) / 2]; };
  const mouse = (type, [x, y], buttons = 0) => cdp('Input.dispatchMouseEvent', { type, x, y, buttons, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: 1 }, sessionId);
  const click = async (node) => { await front(); const at = await middle(node); await mouse('mouseMoved', at); await mouse('mousePressed', at, 1); await mouse('mouseReleased', at); };
  const hover = async (node) => { await front(); await mouse('mouseMoved', await middle(node)); };
  const give = async (node, paths) => cdp('DOM.setFileInputFiles', { backendNodeId: node.backendNodeId, files: paths }, sessionId);
  return { run, shot, find, click, hover, give, front, sessionId };
}
const byClass = (name) => (a) => (a.class || '').split(' ').includes(name);

try {
  let id;
  for (let i = 0; i < 150 && !id; i++) {
    for (const t of (await cdp('Target.getTargets')).targetInfos.filter((t) => t.type === 'service_worker' && t.url.endsWith('/background.js'))) {
      const { sessionId } = await cdp('Target.attachToTarget', { targetId: t.targetId, flatten: true });
      const r = await Promise.race([cdp('Runtime.evaluate', { expression: 'chrome.runtime.getManifest().name', returnByValue: true }, sessionId), sleep(3000)]);
      if (r?.result.value === 'WordTrail') id = new URL(t.url).host;
    }
    await sleep(100);
  }
  ok('the extension loads', id);

  // ---- the player page ----

  const player = await open(`chrome-extension://${id}/player.html`);
  const input = await player.run(`Boolean(document.querySelector('#files'))`);
  ok('the player page asks for a film', input && await player.run(`!document.querySelector('#start').hidden`));
  await player.give(await player.find((a) => a.id === 'files'), [movie, subtitles]);
  await until('subtitles', () => player.run(`WT.app.state.lines.length === ${cues.length}`));
  ok('the film is named from its file', await player.run(`document.title === 'Quiet Town (2019)'`));
  ok('the sentences come up as the file has them', await player.run(`Math.abs(WT.app.state.lines[0].start - ${cues[0].start + LATE}) < 0.05`));
  await player.run(`document.querySelector('video').play()`);
  await until('timing from the sound', () => player.run(`Math.abs(WT.app.state.lines[0].start - ${cues[0].start}) < 0.4`), 800);
  ok('the timing is set from the sound of the film', await player.run(`Boolean(document.querySelector('.film-status .undo'))`));
  await player.shot('film-synced');

  await player.run(`document.querySelector('video').currentTime = ${cues[0].start + 0.2}`);
  await until('the word', () => player.run(`Boolean(document.querySelector('#wordtrail-overlay').shadowRoot.querySelector('.en .w[data-word="fragrant"]'))`));
  await player.run(`document.querySelector('#wordtrail-overlay').shadowRoot.querySelector('.en .w[data-word="fragrant"]').click()`);
  await until('card', () => player.run(`Boolean(document.querySelector('#wordtrail-overlay').shadowRoot.querySelector('.card .actions .btn.primary'))`));
  await player.run(`document.querySelector('#wordtrail-overlay').shadowRoot.querySelector('.card .actions .btn.primary').click()`);
  const saved = await until('word with sound', () => player.run(`chrome.storage.local.get(['words', 'audio:fragrant']).then((d) => (d['audio:fragrant'] ? d.words.find((w) => w.word === 'fragrant') : null))`), 200);
  ok('a word from your film is saved with the film’s own sound, and leads back to it', saved.url.startsWith(`chrome-extension://${id}/player.html#v=f-`) && saved.sentence.includes('fragrant'));

  await player.run(`document.querySelector('.film-bar .adjust').click()`);
  await player.run(`[...document.querySelectorAll('.film-sheet .film-btn')].find((b) => b.textContent.startsWith('+2')).click()`);
  ok('the timing can be moved by hand, and stays so', await player.run(`WT.send({ type: 'film', id: WT.site.videoId() }).then((r) => r.byHand === true)`));
  await player.shot('film-timing');

  // ---- switching it on for a page ----

  for (const path of ['/lesson', '/strict']) {
    const site = await open(origin + path);
    const popup = await open(`chrome-extension://${id}/popup.html`);
    await until('button', () => popup.run(`Boolean(document.querySelector('.run-here'))`));
    await popup.run(`document.querySelector('.run-here').click()`).catch(() => {}); // the popup closes itself
    await site.front();
    await until('layer', () => site.run(`Boolean(document.querySelector('#wordtrail-box') && document.querySelector('#wordtrail-film'))`));
    ok(`${path}: the page cannot look inside our layer`, await site.run(`document.querySelector('#wordtrail-film').shadowRoot === null && !window.WT`));
    if (path === '/strict') await site.give(await site.find((a) => a.accept?.startsWith('.srt')), [subtitles]);
    await site.run(`document.querySelector('video').currentTime = ${path === '/strict' ? cues[0].start + LATE + 0.2 : cues[0].start + 0.2}`);
    const word = await until('word over the video', () => site.find((a) => a['data-word'] === 'fragrant' && byClass('w')(a)));
    ok(`${path}: the sentence is over the video`, await site.run(`(() => { const a = document.querySelector('#wordtrail-box').getBoundingClientRect(), b = document.querySelector('video').getBoundingClientRect(); return Math.abs(a.top - b.top) < 1 && Math.abs(a.width - b.width) < 1; })()`));
    await site.run(`document.querySelector('video').play()`);
    await site.hover(word);
    await until('held', () => site.run(`document.querySelector('video').paused`), 30);
    ok(`${path}: resting on a word holds the video`, true);
    await site.click(word);
    const save = await until('card', () => site.find((a, tag) => tag === 'BUTTON' && a.class === 'btn primary'));
    ok(`${path}: clicking a word opens its card`, save);
    await site.shot(path === '/strict' ? 'page-strict' : 'page-track');
    if (path === '/strict') {
      await site.click(await site.find(byClass('off')));
      await until('gone', () => site.run(`!document.querySelector('#wordtrail-box') && !document.querySelector('#wordtrail-film')`));
      ok('switching off takes everything away', true);
    }
    await cdp('Page.navigate', { url: 'about:blank' }, site.sessionId);
    await sleep(300);
  }

  const app = await open(`chrome-extension://${id}/app.html#history`);
  ok('the history keeps the film, without asking YouTube for a picture', await app.run(`chrome.storage.local.get('watch').then((d) => Object.values(d.watch).flatMap(Object.values).some((v) => v.from === 'file' && v.title === 'Quiet Town (2019)'))`)
    && await app.run(`!document.querySelector('.videos img[src*="ytimg"]')`));
  await app.shot('history');
  ok(`no script errors (${errors.join(' | ').slice(0, 400)})`, !errors.length);
  console.log('All film checks passed');
} catch (e) {
  console.log('FAILED:', e.message, '\nerrors:', errors);
  process.exitCode = 1;
} finally {
  browser.kill();
  server.close();
}
