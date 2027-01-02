import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { cpSync, readFileSync, writeFileSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';

const source = process.argv[2] || fileURLToPath(new URL('../wordtrail', import.meta.url));
const shots = process.argv[3] || mkdtempSync(join(tmpdir(), 'wordtrail-shots-'));
console.log('screenshots:', shots);
// today and two days ago, the way the extension names its days
const dayKey = (back = 0) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - back); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
const TODAY = dayKey(), EARLIER = dayKey(2);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const EN = [[1, 'She runs a small bakery downtown.'], [5, 'The fragrant bread smells wonderful every morning.'], [9, 'Customers queue outside before sunrise.'], [13, 'Her secret ingredient is patience.'], [17, 'Come and taste the difference yourself.']];
const AR = ['هي بتدير مخبز صغير في وسط البلد.', 'ريحة العيش تحفة كل صبح.', 'الزباين بيقفوا طابور قبل الشروق.', 'سرها هو الصبر.', 'تعالى دوق الفرق بنفسك.'];
const track = (texts) => JSON.stringify({ events: texts.map((t, i) => ({ tStartMs: EN[i][0] * 1000, dDurationMs: 3500, segs: [{ utf8: t }] })) });
const PAGE = `<!DOCTYPE html><html><body style="margin:0;background:#fff;display:flex;gap:16px;padding:16px;font-family:sans-serif">
<div id="primary" style="width:854px"><div id="movie_player" class="html5-video-player" style="position:relative;width:854px;height:480px;background:linear-gradient(135deg,#3b4a5a,#1c232b)">
<video style="width:100%;height:100%"></video><div class="ytp-chrome-bottom" style="position:absolute;left:12px;right:12px;bottom:0;height:48px;z-index:59;color:#fff"><div class="ytp-progress-bar" style="position:absolute;left:0;right:0;top:-4px;height:4px;background:#8886"></div><button class="ytp-subtitles-button" aria-pressed="false" style="margin-top:14px">CC</button><div class="ytp-right-controls" style="float:right;height:48px"></div></div></div></div>
<div id="secondary" style="width:400px"><div id="secondary-inner"></div></div>
<script>
const rate=8000,n=rate*60,b=new ArrayBuffer(44+n),v=new DataView(b),t=(o,x)=>[...x].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));t(0,"RIFF");v.setUint32(4,36+n,true);t(8,"WAVEfmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate,true);v.setUint16(32,1,true);v.setUint16(34,8,true);t(36,"data");v.setUint32(40,n,true);new Uint8Array(b,44).forEach((_,i,u)=>{const s=i/rate;u[i]=128+50*Math.sin(2*Math.PI*(300*s+25*s*s))});
document.querySelector("video").src=URL.createObjectURL(new Blob([b],{type:"audio/wav"}));
document.querySelector("#movie_player").getPlayerResponse=()=>({videoDetails:{videoId:new URLSearchParams(location.search).get("v"),title:new URLSearchParams(location.search).get("v")==="recitation"||new URLSearchParams(location.search).get("v")==="dubbed"?"Surah Ghafir سورة غافر":"How a small bakery starts its day, before the whole town wakes up",author:"Slow English"},captions:{playerCaptionsTracklistRenderer:{captionTracks:new URLSearchParams(location.search).get("v")==="recitation"?[{languageCode:"en"}]:new URLSearchParams(location.search).get("v")==="dubbed"?[{languageCode:"en",kind:"asr"},{languageCode:"ar",kind:"asr"}]:new URLSearchParams(location.search).get("v")==="arabic"?[{languageCode:"ar"}]:[{languageCode:"ar",baseUrl:"/api/timedtext?lang=ar&name=Arabic"},{languageCode:"en"},{languageCode:"en",kind:"asr"}]}}});
window.addEventListener("keyup",e=>{if(e.code==="Space")window.ytSpace=(window.ytSpace||0)+1});const cc=document.querySelector(".ytp-subtitles-button");cc.onclick=()=>{const on=cc.getAttribute("aria-pressed")!=="true";cc.setAttribute("aria-pressed",on);if(on){const x=new XMLHttpRequest();x.open("GET","/api/timedtext?v=abc&lang=en&fmt=json3");x.send();}};
</script>`;
const AUTO = JSON.stringify({ events: EN.map(([at, text]) => ({ tStartMs: at * 1000, dDurationMs: 3500, segs: text.replace(/\./g, '').toLowerCase().split(' ').map((w, i) => ({ utf8: (i ? ' ' : '') + w, tOffsetMs: i * 500 })) })) });
const requests = [];
// stand-in thumbnails: a plain picture of a sensible size
import { deflateSync, crc32 } from 'node:zlib';
function png(w, h, [r, g, b]) {
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const body = Buffer.concat([Buffer.from(type), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body)); return Buffer.concat([len, body, crc]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const k = 1 - 0.5 * (x / w) - 0.3 * (y / h); rows[o] = r * k; rows[o + 1] = g * k; rows[o + 2] = b * k; }
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const colours = [[120, 190, 170], [190, 150, 220], [230, 170, 120], [130, 170, 230]];
const server = createServer((req, res) => {
  let body = '';
  req.on('data', (c) => { body += c; });
  req.on('end', () => {
    const url = new URL(req.url, 'http://x');
    if (url.pathname.startsWith('/thumb/')) {
      if (url.pathname.includes('maxresdefault')) { res.statusCode = 404; return res.end(); }
      res.setHeader('content-type', 'image/png'); res.setHeader('access-control-allow-origin', '*');
      return res.end(png(640, 360, colours[url.pathname.length % 4]));
    }
    if (url.pathname.startsWith('/dict/')) {
      const word = decodeURIComponent(url.pathname.split('/').pop());
      res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*');
      return res.end(JSON.stringify({ word, entries: [{ language: { code: 'en' }, partOfSpeech: 'noun', pronunciations: [{ type: 'ipa', text: '/test/' }], forms: [{ word: `${word}s`, tags: ['plural'] }], senses: [`What ${word} means.`, `Another use of ${word}.`, `A rare use of ${word}.`].map((definition) => ({ definition, examples: [`A ${word} here.`], synonyms: [], antonyms: [] })) }] }));
    }
    if (url.pathname === '/release') {
      res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*');
      return res.end(JSON.stringify({ tag_name: 'v0.0.1' }));
    }
    if (url.pathname === '/wiki-api') {
      const word = url.searchParams.get('titles');
      res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*');
      return res.end(JSON.stringify({ query: { pages: [{ title: `File:en-us-${word}.wav`, imageinfo: [{ url: `${origin}/wiki-file/${encodeURIComponent(word)}.wav`, size: 844 }] }] } }));
    }
    if (url.pathname.startsWith('/wiki-file/')) {
      const wav = Buffer.alloc(844); wav.write('RIFF'); wav.writeUInt32LE(836, 4); wav.write('WAVEfmt ', 8); wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(8000, 24); wav.writeUInt32LE(8000, 28); wav.writeUInt16LE(1, 32); wav.writeUInt16LE(8, 34); wav.write('data', 36); wav.writeUInt32LE(800, 40); wav.fill(128, 44);
      res.setHeader('content-type', 'audio/wav'); res.setHeader('access-control-allow-origin', '*');
      return res.end(wav);
    }
    if (url.pathname === '/watch') { res.setHeader('content-type', 'text/html; charset=utf-8'); return res.end(PAGE); }
    if (url.pathname === '/api/timedtext') {
      requests.push(url.search);
      res.setHeader('content-type', 'application/json; charset=utf-8');
      if (url.searchParams.get('lang') === 'ar' && url.searchParams.get('v') === 'abc' && url.searchParams.get('name') !== 'Arabic') return res.end('');
      if (url.searchParams.get('kind') === 'asr') return res.end(AUTO);
      return res.end(url.searchParams.get('lang') === 'ar' || url.searchParams.get('tlang') ? track(AR) : track(EN.map((e) => e[1])));
    }
    // stand-ins for the film and series sources
    if (url.pathname.startsWith('/maze/') || url.pathname.startsWith('/tmdb/')) {
      res.setHeader('content-type', 'application/json'); res.setHeader('access-control-allow-origin', '*');
      const reply = (data, status = 200) => { res.statusCode = status; res.end(JSON.stringify(data)); };
      const image = (name) => ({ medium: `${origin}/thumb/${name}.jpg` });
      if (url.pathname === '/maze/search/shows') return reply([['Slow Town', 1], ['Slow Horses of the North', 2], ['The Slow Kitchen', 3]].map(([name, id]) => ({ show: { id, name, premiered: `201${id}-03-01`, averageRuntime: 24, image: image('p'.repeat(id)), summary: '<p>A small town where nothing is in a hurry, and everyone <b>talks</b> about it.</p>' } })));
      if (url.pathname === '/maze/shows/1/episodes') return reply([[1, 1, 'The first morning'], [1, 2, 'Bread and rain'], [1, 3, 'The long queue'], [1, 4, 'A letter'], [2, 1, 'Back again'], [2, 2, 'The new oven']]
        .map(([season, number, name]) => ({ season, number, name, runtime: 24, airdate: '2020-01-01' })).concat({ season: 2, number: 3, name: 'Not yet', runtime: 24, airdate: '2999-01-01' }));
      if (url.searchParams.get('api_key') !== 'good-key') return reply({ status_message: 'Invalid API key' }, 401);
      if (url.pathname === '/tmdb/authentication') return reply({ success: true });
      if (url.pathname === '/tmdb/search/multi') return reply({ results: [{ media_type: 'movie', id: 7, title: 'The Long Walk Home', release_date: '2019-05-01', poster_path: '/wwww.jpg' }, { media_type: 'person', id: 9, name: 'Nobody' }] });
      if (url.pathname === '/tmdb/movie/7') return reply({ runtime: 118, overview: 'A baker walks across the country to find the flour her mother used.' });
      return reply({}, 404);
    }
    res.setHeader('content-type', 'application/json; charset=utf-8');
    if (url.pathname.endsWith('/models')) return res.end(JSON.stringify({ data: [{ id: 'test-model' }] }));
    if (!url.pathname.endsWith('/chat/completions')) { res.statusCode = 404; return res.end(); }
    const prompt = JSON.parse(body).messages[1].content;
    const content = prompt.includes('only a JSON object') ? JSON.stringify({ meaning: 'مخبز', definition: 'a shop that makes bread', synonyms: 'bread shop, bake house', pos: 'اسم', ipa: 'ˈbeɪkəri', example: 'The bakery opens early.', exampleMeaning: 'المخبز بيفتح بدري.', tip: 'go to the bakery', level: 'B1' })
      : prompt.includes('most useful') ? JSON.stringify([{ word: 'fragrant', meaning: 'ريحته حلوة' }, { word: 'patience', meaning: 'الصبر' }])
      : prompt.includes('probably does not know') ? JSON.stringify([{ word: 'bakery', ar: 'مخبز', en: 'bread shop' }, { word: 'fragrant', ar: 'ريحته حلوة', en: 'smells good' }, { word: 'sunrise', ar: 'الشروق', en: 'early morning' }, { word: 'patience', ar: 'الصبر', en: 'calm waiting' }, { word: 'customers', ar: 'زباين', en: 'buyers' }, { word: 'difference', ar: 'الفرق', en: 'what changes' }])
      : prompt.includes('presentContinuous') ? JSON.stringify([...prompt.matchAll(/^(\d+)\. (.*)$/gm)].flatMap(([, n, line]) => {
        const hit = line.match(/\b(runs|smells|queue)\b/);
        return hit ? [{ n: Number(n), verb: hit[1], base: hit[1].replace(/s$/, ''), tense: 'presentSimple', why: 'This is what happens every day.' }] : [];
      }))
      : prompt.includes('JSON array') ? JSON.stringify([{ question: 'What does she run?', options: ['A bakery', 'A bank', 'A school', 'A farm'], answer: 0 }])
      : 'إجابة تجريبية';
    res.end(JSON.stringify({ choices: [{ message: { content } }] }));
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const origin = `http://127.0.0.1:${server.address().port}`;

const work = mkdtempSync(join(tmpdir(), 'wt-'));
const ext = join(work, 'ext');
cpSync(source, ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, 'manifest.json')));
manifest.host_permissions.push('http://127.0.0.1/*'); // test copy only
for (const c of manifest.content_scripts) c.matches.push('http://127.0.0.1/*');
manifest.web_accessible_resources[0].matches.push('http://127.0.0.1/*');
// A stand-in microphone for the test copy: a tone made inside the page. The real one is never opened, and
// Chrome's own fake device is not used because it delays the video's sound and upsets the timing checks.
writeFileSync(join(ext, 'src/test-mic.js'), `navigator.mediaDevices.getUserMedia = async () => {
  const context = new AudioContext();
  const out = context.createMediaStreamDestination();
  const tone = context.createOscillator();
  const level = context.createGain();
  level.gain.value = 0.3;
  tone.connect(level).connect(out);
  tone.start();
  setInterval(() => { level.gain.value = document.documentElement.dataset.wtQuiet ? 0 : 0.3; }, 40);
  await context.resume();
  return out.stream;
};`);
for (const c of manifest.content_scripts) if (c.js.includes('src/shadow.js')) c.js.unshift('src/test-mic.js');
writeFileSync(join(ext, 'manifest.json'), JSON.stringify(manifest));
// the test page is not on youtube.com, so let it hear about changes too
writeFileSync(join(ext, 'background.js'), readFileSync(join(ext, 'background.js'), 'utf8').replace("url: 'https://www.youtube.com/*'", "url: ['https://www.youtube.com/*', 'http://127.0.0.1/*']"));

writeFileSync(join(ext, 'history.js'), readFileSync(join(ext, 'history.js'), 'utf8').replace("'https://i.ytimg.com/vi/'", `'${origin}/thumb/'`));
writeFileSync(join(ext, 'media.js'), readFileSync(join(ext, 'media.js'), 'utf8').replace("'https://api.themoviedb.org/3'", `'${origin}/tmdb'`).replace("'https://image.tmdb.org/t/p/'", `'${origin}/thumb/'`).replace("'https://api.tvmaze.com'", `'${origin}/maze'`));
writeFileSync(join(ext, 'words.js'), readFileSync(join(ext, 'words.js'), 'utf8').replace("'https://image.tmdb.org/'", `'${origin}/thumb/'`));
writeFileSync(join(ext, 'dictionary.js'), readFileSync(join(ext, 'dictionary.js'), 'utf8').replace("'https://freedictionaryapi.com/api/v1/entries/en/'", `'${origin}/dict/'`).replace("'https://api.dictionaryapi.dev/api/v2/entries/en/'", `'${origin}/dict2/'`));
writeFileSync(join(ext, 'update.js'), readFileSync(join(ext, 'update.js'), 'utf8').replace('`https://api.github.com/repos/${REPO}/releases/latest`', `'${origin}/release'`));
// Branded Chrome no longer loads unpacked extensions from the command line: use Chromium (`npx playwright install chromium`).
writeFileSync(join(ext, 'pronounce.js'), readFileSync(join(ext, 'pronounce.js'), 'utf8').replace("'https://en.wiktionary.org/w/api.php'", `'${origin}/wiki-api'`).replace("'https://upload.wikimedia.org/'", `'${origin}/wiki-file/'`));
const chromeExe = process.env.CHROMIUM_PATH || join(process.env.LOCALAPPDATA, 'ms-playwright/chromium-1234/chrome-win64/chrome.exe');
const profile = join(work, 'profile');
// Tests run in silence. The computer's own voice is not muted by the flag below, so the copy under test speaks at volume 0.
writeFileSync(join(ext, 'src/ui.js'), readFileSync(join(ext, 'src/ui.js'), 'utf8').replace('speechSynthesis.speak(utterance);', 'utterance.volume = 0; speechSynthesis.speak(utterance);'));
const browser = spawn(chromeExe, ['--headless=new', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`,
  `--load-extension=${ext}`, '--window-size=1320,900', '--autoplay-policy=no-user-gesture-required', '--mute-audio', 'about:blank'], { stdio: 'ignore' });

let socket, next = 1;
const waiting = new Map(), errors = [];
const cdp = (method, params = {}, sessionId) => new Promise((resolve, reject) => {
  const late = setTimeout(() => reject(new Error("CDP timeout " + method + " " + JSON.stringify(params).slice(0, 160))), 45000);
  const done = resolve; resolve = (v) => { clearTimeout(late); done(v); };
  const id = next++; waiting.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params, sessionId }));
});
async function until(what, check) {
  for (let i = 0; i < 120; i++) { const value = await check(); if (value) return value; await sleep(100); }
  throw new Error('Timed out: ' + what);
}
const ok = (name, value) => { if (!value) throw new Error('check failed: ' + name); console.log('ok:', name); };
async function open(url) {
  const { targetId } = await cdp('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await cdp('Target.attachToTarget', { targetId, flatten: true });
  await cdp('Runtime.enable', {}, sessionId); await cdp('Page.enable', {}, sessionId);
  await cdp('Page.navigate', { url }, sessionId);
  const run = async (expression) => {
    const r = await cdp('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, sessionId);
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description + ' in ' + expression);
    return r.result.value;
  };
  const front = () => cdp('Target.activateTarget', { targetId });
  const shot = async (name) => {
    await front(); await sleep(250);
    const { data } = await cdp('Page.captureScreenshot', {}, sessionId);
    writeFileSync(join(shots, name), Buffer.from(data, 'base64'));
  };
  const key = async (code, text) => {
    await front();
    for (const type of ['keyDown', 'keyUp']) await cdp('Input.dispatchKeyEvent', { type, code, key: text, ...(type === 'keyDown' && text.length === 1 ? { text } : {}) }, sessionId);
  };
  const scheme = (value) => cdp('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value }] }, sessionId);
  const mouse = async (points, clickCount = 1) => {
    await front();
    const send = (type, [x, y], buttons) => cdp('Input.dispatchMouseEvent', { type, x, y, buttons, button: type === 'mouseMoved' && !buttons ? 'none' : 'left', clickCount }, sessionId);
    await send('mouseMoved', points[0], 0);
    await send('mousePressed', points[0], 1);
    for (const p of points.slice(1)) await send('mouseMoved', p, 1);
    await send('mouseReleased', points.at(-1), 0);
  };
  const hover = async ([x, y]) => { await front(); await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0, button: 'none' }, sessionId); };
  const size = (width, height) => cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false }, sessionId);
  return { run, shot, key, front, scheme, mouse, hover, size };
}

// Which moment of the video is in the middle of the part a saved card plays, read from its pitch.
const heardAt = (where, word) => where.run(`(async () => {
  const clip = (await chrome.storage.local.get('audio:${word}'))['audio:${word}'];
  const sound = await new AudioContext().decodeAudioData(await (await fetch(clip.audio)).arrayBuffer());
  const x = sound.getChannelData(0), rate = sound.sampleRate, middle = (clip.from + clip.to) / 2;
  const rises = [];
  for (let i = Math.max(1, Math.round((middle - 0.1) * rate)); i < Math.min(x.length, Math.round((middle + 0.1) * rate)); i++) {
    if (x[i - 1] < 0 && x[i] >= 0) rises.push(i - x[i] / (x[i] - x[i - 1]));
  }
  if (rises.length < 10) return -1; // nothing there to hear
  const pitch = ((rises.length - 1) * rate) / (rises.at(-1) - rises[0]);
  return Math.round(((pitch - 300) / 50) * 100) / 100;
})()`);

console.log("starting");
try {
  const portFile = join(profile, 'DevToolsActivePort');
  await until('browser start', () => existsSync(portFile));
  await sleep(500);
  const [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
  socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((r, j) => { socket.onopen = r; socket.onerror = j; });
  socket.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description);
    if (m.method === 'Runtime.consoleAPICalled' && ['warning', 'error'].includes(m.params.type)) errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
    const w = waiting.get(m.id); if (!w) return; waiting.delete(m.id);
    m.error ? w.reject(new Error(m.error.message)) : w.resolve(m.result);
  };
  const base = await until('extension loaded', async () => {
    // Chromium's own extensions have workers too, and one of those may never answer: ask ours only, and not for ever.
    for (const t of (await cdp('Target.getTargets')).targetInfos.filter((t) => t.type === 'service_worker' && t.url.endsWith('/background.js'))) {
      try {
        const { sessionId } = await cdp('Target.attachToTarget', { targetId: t.targetId, flatten: true });
        const r = await Promise.race([cdp('Runtime.evaluate', { expression: 'chrome.runtime.getManifest().name', returnByValue: true }, sessionId), new Promise((done) => setTimeout(done, 3000).unref())]);
        if (r?.result.value === 'WordTrail') return t.url.replace('background.js', '');
      } catch { /* a worker that went away */ }
    }
  });

  const app = await open(base + 'app.html#settings');
  await until('settings', () => app.run(`!!document.querySelector('select option[value="custom"]')`));
  await app.run(`(() => { const p = [...document.querySelectorAll('select')].find((s) => s.querySelector('option[value="custom"]')); p.value = 'custom'; p.dispatchEvent(new Event('change'));
    const inputs = p.closest('section').querySelectorAll('input'); inputs[0].value = '${origin}/v1'; inputs[2].value = 'test-model';
    [...p.closest('section').querySelectorAll('button')].at(-1).click(); })()`);
  await until('ai test', () => app.run(`document.body.textContent.includes('إجابة تجريبية')`));
  ok('settings save and test with a stand-in AI', true);
  // the tours stay out of the way until their own turn, at the end
  await app.run(`chrome.storage.local.set({ found: { tourApp: 1, tourVideo: 1 } })`);

  const page = await open(origin + '/watch?v=abc');
  await page.front();
  const O = `document.querySelector('#wordtrail-overlay')?.shadowRoot`;
  const P = `document.querySelector('#wordtrail-panel')?.shadowRoot`;
  const B = `document.querySelector('#wordtrail-button')?.shadowRoot`;
  const video = (code) => page.run(`(async () => { const v = document.querySelector('video'); ${code} })()`);
  const word = (w) => `[...${O}.querySelectorAll('.en .w')].find((x) => x.textContent.toLowerCase() === '${w}')`;
  const pref = async (label) => {
    if (await page.run(`${O}.querySelector('.menu').hidden`)) await page.run(`${B}.querySelector('.wt').click()`);
    await page.run(`[...${O}.querySelectorAll('.menu .seg button')].find((x) => x.textContent === '${label}').click()`);
    await until('pressed ' + label, () => page.run(`[...${O}.querySelectorAll('.menu .seg button')].find((x) => x.textContent === '${label}').getAttribute('aria-pressed') === 'true'`));
    await page.run(`${B}.querySelector('.wt').click()`);
  };

  await until('captions', () => requests.some((q) => q.includes('lang=ar')));
  await video('v.currentTime = 1.2; await v.play();');
  await until('subtitle', () => page.run(`${O}?.querySelector('.en').textContent.includes('small bakery')`));
  ok('one sentence on the video, YouTube captions hidden', await page.run(`document.documentElement.classList.contains('wt-hide-captions')`));
  await until('column', () => page.run(`document.querySelectorAll('#secondary-inner > #wordtrail-panel').length === 1 && ${P}.querySelectorAll('.lines li').length === 5`));
  ok('the transcript sits beside the video, not on it', await page.run(`(() => { const p = document.querySelector('#wordtrail-panel').getBoundingClientRect(); const v = document.querySelector('#movie_player').getBoundingClientRect(); return p.left >= v.right && Math.abs(p.height - v.height) < 2; })()`));
  ok('and the video keeps playing', await video('return !v.paused'));
  // theater mode: a wide player with black bars beside the picture
  const stageSize = () => page.run(`Number(${O}.querySelector('.stage').style.getPropertyValue('--s'))`);
  await page.run(`document.querySelector('#movie_player').style.width = '1600px'`);
  await sleep(700);
  ok('the subtitles follow the size of the picture, not of the black bars', await stageSize() < 1);
  await page.run(`document.querySelector('#movie_player').style.width = '854px'`);
  // some videos have captions burnt into the picture: the subtitles can be taken somewhere else
  const boxAt = () => page.run(`(() => { const r = ${O}.querySelector('.subs').getBoundingClientRect(); const s = ${O}.querySelector('.stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, stageTop: s.top, stageLeft: s.left, stageW: s.width }; })()`);
  const placed = () => app.run(`chrome.storage.local.get('prefs').then((d) => ({ lift: d.prefs?.lift, slide: d.prefs?.slide }))`);
  await video('v.pause(); v.currentTime = 1.2;');
  await sleep(500);
  const usual = await boxAt();
  const edge = [usual.x + 5, usual.y + usual.h / 2]; // the box's own padding, not a word
  await page.mouse([edge, [edge[0] + 20, edge[1] - 100], [edge[0] + 60, edge[1] - 600]]);
  await sleep(400);
  const high = await boxAt();
  ok('the subtitles can be dragged up the picture, and stay inside it', high.y < usual.y - 150 && high.y >= high.stageTop + 30 && high.x > usual.x + 20 && high.x + high.w <= high.stageLeft + high.stageW);
  await until('place saved', async () => (await placed()).lift > 0.3);
  ok('the place is remembered', true);
  await sleep(400);
  ok('and survives the next redraw', Math.abs((await boxAt()).y - high.y) < 3);
  await page.run(`${word('bakery')}.click()`);
  await sleep(400);
  ok('with the line at the top the word card opens under it', await page.run(`(() => { const c = ${O}.querySelector('.card').getBoundingClientRect(); const w = ${word('bakery')}.getBoundingClientRect(); return c.top >= w.bottom; })()`));
  await page.shot('moved.png');
  await page.run(`${word('bakery')}.click()`);
  const now = await boxAt();
  const grab = [now.x + 5, now.y + now.h / 2];
  await page.mouse([grab]);
  await page.mouse([grab], 2);
  await until('put back', async () => (await placed()).lift === -1);
  await sleep(500);
  ok('a double click puts them back where they were', Math.abs((await boxAt()).y - usual.y) < 3);
  await video('await v.play();');
  ok('Arabic line is blurred until hover', await until('tr', () => page.run(`${O}.querySelector('.tr').classList.contains('peek') && ${O}.querySelector('.tr').textContent.includes('مخبز')`)));
  await sleep(400);
  ok('words light up with the voice', await page.run(`!!${O}.querySelector('.tok.now') && !!${O}.querySelector('.tok.later')`));
  // the next line starts at 5.0 s and its third word at 6.0 s: neither may wait for the next tenth of a second
  const onTime = await page.run(`(async () => {
    const v = document.querySelector('video');
    const en = ${O}.querySelector('.en');
    v.pause(); v.currentTime = 4.2;
    await new Promise((r) => setTimeout(r, 400));
    const at = {};
    const seen = new MutationObserver(() => {
      if (!at.line && en.textContent.includes('fragrant')) at.line = v.currentTime;
      if (!at.word && [...en.querySelectorAll('.tok.now')].some((x) => x.textContent.includes('bread'))) at.word = v.currentTime;
    });
    seen.observe(en, { subtree: true, childList: true, attributes: true });
    await v.play();
    await new Promise((r) => setTimeout(r, 2300));
    seen.disconnect();
    return at;
  })()`);
  console.log('on screen at', JSON.stringify(onTime));
  ok('a line and its words come up no later than they are spoken', onTime.line > 4.5 && onTime.line <= 5 && onTime.word > 5.6 && onTime.word <= 6);
  await video('v.currentTime = 1.2;'); // back on the first line for what follows
  ok('the button sits in the control bar', await page.run(`document.querySelector('.ytp-right-controls').firstElementChild?.id === 'wordtrail-button'`));
  await until('hints', () => page.run(`${O}.querySelector('.w.hard[data-gloss="مخبز"]') !== null`));
  ok('hard words get a short Arabic hint, at most two a sentence', await page.run(`${O}.querySelectorAll('.w.hard').length <= 2`));
  ok('no dots on the progress bar before you save anything', await page.run(`document.querySelectorAll('.wt-dots i').length === 0`));
  await video('v.currentTime = 2.4;');
  await sleep(400);
  await page.shot('watch.png');

  await video('v.pause(); v.currentTime = 2.4;');
  await page.run(`${B}.querySelector('.wt').click()`);
  await sleep(350);
  await page.shot('menu.png');
  await page.run(`${B}.querySelector('.wt').click()`);
  await pref('English');
  await until('english hints', () => page.run(`${O}.querySelector('.w.hard[data-gloss="bread shop"]') !== null`));
  ok('English only: hints in English, no Arabic line', await page.run(`${O}.querySelector('.tr').hidden`));
  await video('v.currentTime = 2.4;');
  await sleep(300);
  await page.shot('english.png');

  await video('await v.play();');
  await page.run(`${word('bakery')}.click()`);
  ok('word card opens and pauses', await video('return v.paused') && await page.run(`!${O}.querySelector('.card').hidden`));
  await page.run(`${word('bakery')}.click()`);
  ok('pressing the same word again puts its card away and goes on playing', await page.run(`${O}.querySelector('.card').hidden`) && await video('return !v.paused'));
  await page.run(`${word('bakery')}.click()`);
  await page.run(`${O}.querySelector('.card .meaning .btn.primary').click()`);
  await until('meaning', () => page.run(`${O}.querySelector('.card .big')?.textContent === 'a shop that makes bread'`));
  await sleep(900);
  ok('what the AI adds opens on a page beside the card, not under it', await page.run(`(() => { const c = ${O}.querySelector('.card').getBoundingClientRect(); const a = ${O}.querySelector('.aipage'); const r = a.getBoundingClientRect(); return !a.hidden && r.left >= c.right && !!a.querySelector('.ai-text') && !${O}.querySelector('.card .meaning > .field:not(details)') && !${O}.querySelector('.card .extra').textContent; })()`));
  await page.shot('card-ai.png');
  ok('the meaning is in English, with no Arabic on screen', await page.run(`!/[\\u0600-\\u06FF]/.test(${O}.querySelector('.card .meaning').textContent)`));
  ok('the card itself speaks English', await page.run(`${O}.querySelector('.aipage').textContent.includes('Similar words') && ${O}.querySelector('.card').textContent.includes('Show in Arabic')`));
  await cdp('Browser.grantPermissions', { permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'] });
  const clipboard = () => page.run(`navigator.clipboard.readText()`);
  await page.front();
  await page.run(`${O}.querySelector('.card .more .ask').click()`);
  await until('copied', async () => (await clipboard()).includes('"bakery"'));
  const copied = await clipboard();
  ok('Copy for Claude on a word takes the word, its sentence, the lines around it and the level', /Context[^\n]*\n[\s\S]*^> .*bakery/m.test(copied) && /My level is (A1|A2|B1|B2) and my goal is/.test(copied) && copied.includes('easy English'));
  ok('and says so', await page.run(`document.querySelector('#wordtrail-note').textContent.startsWith('Copied')`));
  ok('the sentence on the video and every transcript line have it too', await page.run(`!!${O}.querySelector('.tools .ask') && ${P}.querySelectorAll('.lines li > .ask').length === 5 && !!${P}.querySelector('header .ask')`));
  await page.run(`${P}.querySelector('header .ask').click()`);
  await until('video copied', async () => (await clipboard()).includes('This is from a video'));
  ok('the panel can hand over the whole video', (await clipboard()).includes('bakery'));
  ok('the card keeps every action, grouped: four ways to hear, two choices, then the sentence tools', await page.run(`(() => { const c = ${O}.querySelector('.card'); const n = (q) => c.querySelectorAll(q).length; return n('.listen .ib') === 4 && n('.decide .btn') === 2 && n('.more .tool') === 3 && !!c.querySelector('header .ib'); })()`));
  await page.run(`${O}.querySelector('.card .meaning .btn.quiet').click()`);
  await until('arabic', () => page.run(`${O}.querySelector('.card .arabic .big')?.textContent === 'مخبز'`));
  ok('Arabic appears for this word on request', true);
  await sleep(350);
  ok('the Arabic and the Save button are both in view', await page.run(`(() => { const c = ${O}.querySelector('.card').getBoundingClientRect(); return ['.arabic .big', '.actions .btn.primary'].every((q) => { const r = ${O}.querySelector('.card ' + q).getBoundingClientRect(); return r.top >= c.top && r.bottom <= c.bottom; }); })()`));
  await page.shot('card.png');
  await page.run(`${O}.querySelector('.card .actions .btn.primary').click()`);
  await until('saved', () => page.run(`${O}.querySelector('.card .actions .btn.primary').disabled`));
  await until('counter', () => page.run(`${B}.querySelector('b').textContent === '1'`));
  await until('learning colour', () => page.run(`${O}.querySelector('.en .w[data-word="bakery"]').dataset.mark === 'learning'`));
  ok('saved word is marked and counted on the button', true);
  // a note of one's own, right there
  await until('the note box on the card', () => page.run(`Boolean(${O}.querySelector('.card .noting textarea')) && !${O}.querySelector('.card .noting').hidden`));
  await page.run(`(() => { const i = ${O}.querySelector('.card .noting textarea'); i.focus(); i.value = 'where the bread comes from'; i.dispatchEvent(new Event('input')); })()`);
  await page.key('Enter', 'Enter');
  const memoOf = (word) => app.run(`chrome.storage.local.get('words').then((d) => d.words.find((w) => w.word === ${JSON.stringify(word)})?.memo || '')`);
  await until('the note kept', async () => (await memoOf('bakery')) === 'where the bread comes from');
  await sleep(400);
  ok('a note can be written as the word is saved, and stays in its box', await page.run(`${O}.querySelector('.card .noting textarea').value === 'where the bread comes from'`));
  await page.shot('note-card.png');
  await until('dots', () => page.run(`document.querySelectorAll('.wt-dots i').length === 1`));
  ok('your saved word gets a dot on the progress bar', true);
  await until('taping', () => page.run(`!${O}.querySelector('.taping').hidden`));
  ok('saving records the sentence from the video, and says so', true);
  await page.run(`[...${O}.querySelectorAll('.card .more .tool')].find((b) => b.textContent.includes('Grammar')).click()`);
  await until('grammar on the page', () => page.run(`${O}.querySelectorAll('.aipage .ai-turn .ai-text').length === 2`));
  ok('the next question joins the same page', await page.run(`${O}.querySelector('.card .extra').textContent === '' && ${O}.querySelector('.aipage .ai-about').textContent.includes('bakery')`));
  await sleep(300);
  await page.shot('card-ai-grammar.png');
  await page.key('Escape', 'Escape');
  await until('AI page closed', () => page.run(`${O}.querySelector('.aipage').hidden`));
  ok('Escape puts the page away first, and the card stays', await page.run(`!${O}.querySelector('.card').hidden`));
  await page.key('Escape', 'Escape');
  await until('card closed', () => page.run(`${O}.querySelector('.card').hidden`));
  const stored = (word) => app.run(`chrome.storage.local.get('audio:${word}').then((d) => { const a = d['audio:${word}']; return a ? { size: a.audio.length, from: a.from, to: a.to, type: a.audio.slice(0, 22) } : null })`);
  const clip = await until('sound stored', () => stored('bakery'));
  console.log('stored sound:', JSON.stringify(clip));
  ok('the card keeps the sound, with the word marked inside it', clip.type.startsWith('data:audio/webm') && clip.size > 2000 && clip.to > clip.from && clip.from > 0.5);
  const bakery = await heardAt(app, 'bakery');
  console.log('bakery: the clip plays video time', bakery);
  ok('the part a card plays is the word itself, not something before or after it', Math.abs(bakery - 3.28) < 0.1);
  await until('resumed', () => video('return !v.paused'));
  ok('Escape closes the card and the video carries on after recording', await page.run(`${O}.querySelector('.taping').hidden`));
  await pref('عربي');

  await page.key('KeyD', 'd');
  await until('next line', () => video('return v.currentTime >= 5 && v.currentTime < 7'));
  await page.key('KeyA', 'a');
  await until('previous line', () => video('return v.currentTime >= 1 && v.currentTime < 3'));
  ok('A and D move by sentence', true);

  await page.key('KeyQ', 'q');
  await sleep(600);
  await video('v.currentTime = 3; await v.play();');
  await until('held', () => video('return v.paused && v.currentTime > 4 && v.currentTime < 4.6')).catch(async (e) => {
    console.log(await video('return [v.currentTime, v.paused, v.playbackRate]'), await page.run(`[${O}.querySelector('.en').textContent, ${O}.querySelectorAll('.after .btn').length, ${B}.querySelector('.wt').className, document.visibilityState, ${O}.querySelector('.menu').hidden]`));
    throw e;
  });
  await until('study bar', () => page.run(`${O}.querySelectorAll('.after .btn').length === 3`));
  ok('study mode holds after the sentence and offers replay, translate, continue', await page.run(`${O}.querySelector('.en').textContent.includes('small bakery')`));
  await sleep(350);
  await page.shot('study.png');
  await page.run(`${O}.querySelector('.after .btn.strong').click()`);
  await until('continues', () => video('return v.currentTime > 5.4'));
  ok('continue plays on', await video('return !v.paused'));

  await video('v.pause();');
  await until('the button on the video', () => page.run(`!!${O}.querySelector('.ear:not([hidden])')`));
  await page.shot('game-button.png');
  await page.run(`${O}.querySelector('.ear').click()`);
  await until('game setup', () => page.run(`!!${O}.querySelector('.game-panel:not([hidden]) .game-start')`));
  ok('the button on the video opens the game, asking how to play first', await video('return v.paused'));
  ok('the button goes while the game is on', await until('button gone', () => page.run(`${O}.querySelector('.ear').hidden`)));
  await sleep(450);
  await page.shot('game-setup.png');
  await page.run(`${O}.querySelector('.game-start').click()`);
  await sleep(300); // starting the game moves the video itself first
  await video('v.currentTime = 9.2; await v.play();');
  await until('gap', () => page.run(`!!${O}.querySelector('.w.gap') && ${O}.querySelectorAll('.pick').length === 3`));
  // on the way to the choices the pointer crosses the words of the line: nothing may mark them or stop the video
  const crossing = await page.run(`(() => { const r = ${O}.querySelector('.en .w:not(.gap)').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  await page.hover([crossing[0] - 3, crossing[1]]);
  await page.hover(crossing);
  await sleep(250);
  ok('in the game, passing over a word neither stops the video nor marks it', await video('return !v.paused') && await page.run(`getComputedStyle(${O}.querySelector('.en .w:not(.gap)')).pointerEvents === 'none' && !${O}.querySelector('.en .ck, .en .w.hard, .en .w u')`));
  await video('v.pause(); await v.play();');
  await sleep(200);
  ok('pausing and playing again keeps the choices on screen', await page.run(`${O}.querySelectorAll('.pick').length === 3`));
  await until('held for the answer', () => video('return v.paused && v.currentTime > 12')).catch(async (e) => {
    console.log(await video('return [v.currentTime, v.paused, v.ended, v.playbackRate]'), await page.run(`[${O}.querySelector('.en').textContent, ${O}.querySelectorAll('.pick').length, !!${O}.querySelector('.w.gap'), ${O}.querySelector('.loop').hidden]`));
    throw e;
  });
  ok('challenge hides a word and waits', true);
  await sleep(300);
  await page.shot('challenge.png');
  await page.run(`{ const g = ${O}.querySelector('.w.gap'); [...${O}.querySelectorAll('.pick')].find((x) => x.textContent !== g.dataset.word).click() }`);
  ok('a wrong pick is ruled out', await page.run(`${O}.querySelectorAll('.pick:disabled').length === 1`));
  await page.run(`{ const g = ${O}.querySelector('.w.gap'); [...${O}.querySelectorAll('.pick')].find((x) => x.textContent === g.dataset.word).click() }`);
  ok('the right word fills the gap and playback goes on', await until('won', () => page.run(`!!${O}.querySelector('.w.won') && !document.querySelector('video').paused`)));
  ok('then the Arabic comes up under it', await page.run(`!${O}.querySelector('.tr').hidden && /[\\u0600-\\u06FF]/.test(${O}.querySelector('.tr').textContent)`));
  await sleep(400);
  await page.shot('game-won.png');
  await until('on to the next sentence by itself', () => video('return !v.paused && v.currentTime > 13'));
  await until('the next question', () => page.run(`!!${O}.querySelector('.w.gap') && ${O}.querySelectorAll('.pick').length === 3`));
  await page.front();
  await page.run(`window.ytSpace = 0; { const g = ${O}.querySelector('.w.gap'); [...${O}.querySelectorAll('.pick')].find((x) => x.textContent === g.dataset.word).click() }`);
  await page.key('Space', ' ');
  await sleep(200);
  ok('Space after an answer goes on, and YouTube never sees the key', await video('return !v.paused') && await page.run(`window.ytSpace === 0 && !${O}.querySelector('.w.won')`));
  await until('past the end of that sentence without stopping', () => video('return !v.paused && v.currentTime > 16.8'));
  ok('a sentence passed on before it ended does not stop at its end', true);
  await video('v.pause(); v.currentTime = 9.2; await v.play();');
  ok('going back to a sentence asks about it again', await until('asked again', () => page.run(`!!${O}.querySelector('.w.gap') && ${O}.querySelectorAll('.pick').length === 3`)));
  await video('v.pause();');
  await pref('تفرّج');
  ok('and comes back after it', await until('button back', () => page.run(`!${O}.querySelector('.ear').hidden`)));

  // the column beside the video
  const column = () => page.run(`!!document.querySelector('#secondary-inner > #wordtrail-panel')`);
  await page.run(`${P}.querySelectorAll('.time')[2].click()`);
  await until('seek from column', () => video('return v.currentTime >= 9 && v.currentTime < 11'));
  ok('a time in the column jumps the video and the column stays', await column());
  await video('v.pause();');
  await page.key('KeyE', 'e');
  await until('column hidden', async () => !(await column()));
  await page.key('KeyE', 'e');
  await until('column back', column);
  ok('E hides and shows the column', true);
  await sleep(300);
  await page.shot('column.png');
  await pref('English');
  await until('english column', () => page.run(`${P}.querySelector('nav button').textContent === 'Transcript'`));
  ok('English: the column has no Arabic at all', await page.run(`!/[\\u0600-\\u06FF]/.test(${P}.querySelector('.panel').textContent)`));
  await page.shot('column-en.png');
  await pref('عربي');
  await until('arabic column', () => page.run(`${P}.querySelectorAll('.tr').length === 5`));
  ok('Arabic: the column shows the translation', true);

  // full screen or Shorts have no column: the same panel opens over the video
  await page.run(`document.querySelector('#secondary').style.display = 'none'`);
  await until('column gone', () => page.run(`!document.querySelector('#wordtrail-panel')`));
  await page.key('KeyE', 'e');
  await until('transcript', () => page.run(`${P}?.querySelectorAll('.lines li').length === 5`));
  ok('with no column, E opens it over the video', await page.run(`document.querySelector('#movie_player #wordtrail-panel') !== null && ${O}.querySelector('.dock').hidden`));
  await sleep(400);
  await page.shot('sheet.png');
  await page.run(`${P}.querySelector('.lines .w').click()`);
  await until('card over sheet', () => page.run(`!${O}.querySelector('.card').hidden`));
  await page.key('Escape', 'Escape');
  await sleep(200);
  ok('Escape closes only the card first', await page.run(`${O}.querySelector('.card').hidden && !!document.querySelector('#wordtrail-panel')`));
  await page.run(`${P}.querySelectorAll('nav button')[1].click()`);
  await until('word list', () => page.run(`${P}.querySelectorAll('.vocab li').length > 4`));
  await page.run(`${P}.querySelector('.body .btn.wide').click()`);
  await until('picks', () => page.run(`${P}.querySelectorAll('.picks .choice').length === 2`));
  ok('new words and AI picks listed', true);
  await page.run(`${P}.querySelectorAll('.vocab li')[0].querySelectorAll('.ib')[1].click()`);
  await sleep(400);
  await page.run(`${P}.querySelectorAll('nav button')[2].click()`);
  await page.run(`${P}.querySelectorAll('.choice')[1].click()`);
  await until('gap question', () => page.run(`${P}.querySelector('.quote')?.textContent.includes('_____')`));
  await page.run(`${P}.querySelector('.option').click()`);
  ok('fill the gap marks the answer', await page.run(`!!${P}.querySelector('.option.right')`));
  await page.run(`${P}.querySelector('.ex-head .btn').click()`);
  await page.run(`${P}.querySelectorAll('.choice')[2].click()`);
  await page.run(`{ const a = ${P}.querySelector('textarea'); a.value = 'she runs the bread customers her come'; ${P}.querySelector('.row .btn.primary').click() }`);
  ok('dictation is scored', await page.run(`!!${P}.querySelector('.hit') && !!${P}.querySelector('.miss')`));
  await page.shot('dictation.png');
  await page.run(`${P}.querySelector('.ex-head .btn').click()`);
  await page.run(`${P}.querySelectorAll('.choice')[4].click()`);
  await until('comprehension', () => page.run(`${P}.querySelector('.quote')?.textContent.includes('What does she run')`));
  ok('comprehension questions', true);
  await page.key('Escape', 'Escape');
  await until('sheet closed', () => page.run(`!document.querySelector('#wordtrail-panel')`));
  ok('Escape closes the sheet', await until('dock back', () => page.run(`!${O}.querySelector('.dock').hidden`)));
  await page.run(`document.querySelector('#secondary').style.display = ''`);
  await until('column again', column);

  await video('v.currentTime = 59.3; await v.play();');
  await until('finale', () => page.run(`!${O}.querySelector('.finale').hidden`));
  ok('the end of the video offers the saved words', await page.run(`${O}.querySelectorAll('.moments button').length === 1`));
  await sleep(500);
  await page.shot('finale.png');
  await page.run(`${O}.querySelector('.moments button').click()`);
  await until('moment', () => video('return v.currentTime >= 1 && v.currentTime < 3 && !v.paused'));
  ok('tapping a word replays its moment', true);
  await video('v.pause();');

  // flashcards
  await app.front();
  await app.run(`location.hash = '#review'`);
  await until('card', () => app.run(`!!document.querySelector('.flashcard .face')`));
  ok('review shows two new words', await app.run(`document.querySelector('.count.new').textContent.includes('2')`));
  await app.key('Space', ' ');
  await until('ratings', () => app.run(`document.querySelectorAll('.rate').length === 4`));
  console.log('intervals offered:', await app.run(`[...document.querySelectorAll('.rate small')].map((s) => s.textContent).join(' | ')`));
  await app.shot('review.png');
  await app.run(`document.querySelector('.flashcard .face .sound').focus()`);
  await app.key('Space', ' ');
  await sleep(600);
  ok('Space on a focused button presses it, and grades nothing', await app.run(`document.querySelectorAll('.rate').length === 4 && document.querySelector('.count.new').textContent.includes('2')`));
  await app.run(`document.activeElement.blur()`);
  await app.key('Digit4', '4');
  await until('next card', () => app.run(`document.querySelectorAll('.rate').length === 0 && document.querySelector('.count.new').textContent.includes('1')`));
  ok('rating with the keyboard moves on', true);
  // the review pages with English chosen: the video's sound, and Arabic only when asked for
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'en' } })`);
  await app.run(`location.hash = '#words'`);
  await until('words in english', () => app.run(`document.documentElement.lang === 'en' && !!document.querySelector('.wordlist .sound')`));
  ok('My words shows no Arabic when English is chosen', await app.run(`!/[\\u0600-\\u06FF]/.test(document.querySelector('.wordlist').textContent)`));
  ok('a recorded word has the video sound button', await app.run(`!!document.querySelector('.wordlist .sound.real[title="Sound from the video"]')`));
  await app.run(`(() => { const real = AudioBufferSourceNode.prototype.start; window.played = []; AudioBufferSourceNode.prototype.start = function (...a) { window.played.push([this.buffer.duration, ...a, this.buffer.getChannelData(0).reduce((m, x) => Math.max(m, Math.abs(x)), 0)]); return real.apply(this, a); }; })()`);
  await app.run(`document.querySelector('.wordlist .sound.real').click()`);
  const played = await until('played', () => app.run(`window.played[0] || null`));
  console.log('played [length, when, from, how long, loudest]:', JSON.stringify(played.map((x) => Math.round(x * 100) / 100)));
  ok('it plays just the word out of the recording, and the recording is not silent', played[0] > 3 && played[3] < 1.5 && played[4] > 0.05);
  await app.shot('mywords-en.png');
  await app.run(`location.hash = '#review'`);
  await until('card en', () => app.run(`!!document.querySelector('.flashcard .face')`));
  await app.run(`document.querySelector('.flashcard .btn.primary').click()`);
  await until('back en', () => app.run(`document.querySelectorAll('.rate').length === 4`));
  ok('the back of a card has no Arabic on screen, only a button for it', await app.run(`(() => { const f = document.querySelector('.flashcard .face'); return !/[\\u0600-\\u06FF]/.test(f.textContent); })()`));
  await app.shot('review-en.png');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar' } })`);
  await app.run(`location.hash = '#home'`);
  await sleep(600);
  await app.run(`location.hash = '#review'`);
  await until('card ar', () => app.run(`document.documentElement.lang === 'ar' && !!document.querySelector('.flashcard .face')`));
  await app.run(`document.querySelector('.flashcard .btn.primary').click()`);
  await until('ratings again', () => app.run(`document.querySelectorAll('.rate').length === 4`));
  await app.run(`document.querySelector('.rate.r3').click()`);
  await until('third', () => app.run(`document.querySelectorAll('.rate').length === 0`));
  ok('a card in learning stays in the session', await app.run(`document.querySelector('.count.learning').textContent.includes('1')`));

  // live dashboard
  const home = await open(base + 'app.html#home');
  await until('tiles', () => home.run(`document.querySelectorAll('.tile').length === 4`));
  const total = () => home.run(`Number(document.querySelectorAll('.tile strong')[0].textContent)`);
  ok('dashboard counts the saved words', await total() === 2);
  await app.run(`chrome.runtime.sendMessage({ type: 'saveWord', word: 'sunrise', sentence: 'Customers queue outside before sunrise.' })`);
  await until('live update', async () => (await total()) === 3);
  ok('dashboard updates by itself', true);
  ok('heatmap ends on today, with its activity', await home.run(`(() => { const c = document.querySelector('.heat').lastElementChild; return c.dataset.level !== '0' && c.dataset.day === '${TODAY}'; })()`));
  console.log('time zone:', await home.run(`Intl.DateTimeFormat().resolvedOptions().timeZone`));
  await home.shot('home.png');
  await home.scheme('dark');
  await home.shot('home-dark.png');

  // a word saved without sound picks it up when its sentence next plays
  await page.front();
  await sleep(400);
  await video('v.muted = false; v.volume = 1; v.playbackRate = 1; v.currentTime = 8.4; await v.play();');
  const later = await until('overheard', () => app.run(`chrome.storage.local.get('audio:sunrise').then((d) => d['audio:sunrise'] ? [d['audio:sunrise'].from, d['audio:sunrise'].to] : null)`));
  console.log('overheard word at:', JSON.stringify(later.map((x) => Math.round(x * 100) / 100)));
  ok('a word saved without sound gets it when its sentence plays by, with no jump back', await video('return v.currentTime > 12 && !v.paused'));
  const sunrise = await heardAt(app, 'sunrise');
  console.log('sunrise: the clip plays video time', sunrise);
  ok('and the part it plays is that word', Math.abs(sunrise - 11.585) < 0.1);
  // a recording made the old way is made again the next time its sentence plays
  await app.run(`chrome.storage.local.get('words').then((d) => chrome.storage.local.set({ words: d.words.map((w) => (w.word === 'bakery' ? { ...w, audio: true } : w)) }))`);
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: {} })`);
  await sleep(600);
  await video('v.currentTime = 0.4; await v.play();');
  await until('recorded again', () => app.run(`chrome.storage.local.get('words').then((d) => d.words.find((w) => w.word === 'bakery').audio === 2)`));
  const redone = await heardAt(app, 'bakery');
  console.log('bakery recorded again: the clip plays video time', redone);
  ok('an old recording is replaced the next time its sentence plays', Math.abs(redone - 3.28) < 0.1);
  await video('v.pause();');
  await app.front();
  await app.run(`location.hash = '#words'`);
  await until('word page', () => app.run(`document.querySelectorAll('.wordlist li').length === 3`));
  ok('saved words listed', true);
  ok('saved words sit in groups by level', await app.run(`document.querySelectorAll('.wl-group').length >= 1 && !!document.querySelector('.wordlist .lv')`));
  await app.run(`document.querySelector('.wl-tabs [data-level="latest"]').click()`);
  ok('Latest lists them newest first, under the day they were saved', await until('latest', () => app.run(`chrome.storage.local.get('words').then(({ words }) => { const newest = [...words].sort((a, b) => b.created - a.created).map((w) => w.word); const shown = [...document.querySelectorAll('.wordlist li')].map((li) => li.dataset.word); return shown.join() === newest.join() && document.querySelector('.wl-group summary span').textContent === (document.documentElement.lang === 'ar' ? 'النهارده' : 'Today'); })`)));
  ok('words stand side by side as tiles, not one to a line', await app.run(`(() => { const [a, b] = document.querySelectorAll('.wordlist li'); return a.offsetTop === b.offsetTop && a.offsetLeft !== b.offsetLeft && Boolean(document.querySelector('.wl-legend i.new')); })()`));
  await app.shot('mywords-latest.png');
  await app.run(`document.querySelector('.wl-tabs [data-level="all"]').click()`);
  await until('all again', () => app.run(`document.querySelectorAll('.wordlist li').length === 3`));
  await app.run(`document.querySelector('.wordlist li .wl-open').click()`);
  await until('the word beside the list', () => app.run(`!!document.querySelector('.wl-side.open .dict-senses')`));
  ok('a pressed word is explained beside the list, from the dictionary, without AI', await app.run(`document.querySelector('.wl-side .dict-senses').textContent.includes('means')`));
  ok('with nothing empty written out', await app.run(`!/\\bnull\\b|\\bundefined\\b/.test(document.querySelector('.wl').textContent)`));
  ok('a long entry shows two meanings and keeps the rest folded', await app.run(`(() => { const d = document.querySelector('.wl-side'); return d.querySelector('.dict-senses').children.length === 2 && !d.querySelector('.dict-more').open && d.querySelector('.dict-more li').textContent.includes('rare'); })()`));
  ok('and its Arabic waits behind a blur', await app.run(`(() => { const v = document.querySelector('.wl .veil:not(.open)'); if (!v) return false; v.click(); return v.classList.contains('open'); })()`));
  await sleep(300);
  await app.shot('mywords-groups.png');
  await app.run(`document.querySelector('.files-open').click()`);
  await sleep(300);
  await app.shot('files.png');
  ok('export and backup wait behind one button', await app.run(`document.querySelector('.files').matches(':popover-open') && document.querySelectorAll('.files .btn').length === 4`));
  await app.run(`document.querySelector('.files').hidePopover()`);
  await app.run(`document.querySelector('.wl-side header .ib:last-child').click()`);
  // what you are doing on this page survives a change underneath it
  await app.run(`[...document.querySelectorAll('.panel')].at(-1).querySelector('button').click()`);
  await until('quiz on the page', () => app.run(`!!document.querySelector('.question .option')`));
  await app.run(`(() => { const d = new DataTransfer(); d.items.add(new File([JSON.stringify({ app: 'wordtrail', words: [] })], 'b.json')); const input = document.querySelector('input[type=file]'); input.files = d.files; input.dispatchEvent(new Event('change')); })()`);
  await app.run(`chrome.runtime.sendMessage({ type: 'mark', words: ['zzqq'], status: 'known' })`);
  await sleep(900);
  ok('a quiz in progress stays when something changes elsewhere', await app.run(`!!document.querySelector('.question .option')`));
  ok('and so does the message after a restore', await app.run(`/\\d/.test(document.querySelector('#main [role="status"]').textContent)`));
  // one button writes everything, the keys too, and the same Restore brings it back
  await app.run(`location.hash = '#settings'`);
  await until('everything button', () => app.run(`[...document.querySelectorAll('#main button')].some((b) => /with keys|ومعاها المفاتيح/.test(b.textContent))`));
  const file = await app.run(`(async () => {
    localStorage.setItem('card', '{"look":"night"}');
    const click = HTMLAnchorElement.prototype.click;
    const got = new Promise((done) => { HTMLAnchorElement.prototype.click = function () { fetch(this.href).then((r) => r.text()).then((text) => done({ name: this.download, text })); }; });
    [...document.querySelectorAll('#main button')].find((b) => /with keys|ومعاها المفاتيح/.test(b.textContent)).click();
    const out = await got; HTMLAnchorElement.prototype.click = click; return out;
  })()`);
  const dump = JSON.parse(file.text);
  ok('one button saves everything, settings and keys included', /^wordtrail-everything-/.test(file.name) && dump.words.length > 0 && dump.prefs && dump.everything.settings.customBase === `${origin}/v1` && dump.everything.settings.models.custom === 'test-model' && dump.everything.page.card === '{"look":"night"}');
  dump.everything.settings.keys.openai = 'sk-from-file';
  await app.run(`(() => { localStorage.removeItem('card'); const d = new DataTransfer(); d.items.add(new File([${JSON.stringify(JSON.stringify(dump))}], 'all.json')); const input = document.querySelector('#main input[type=file][accept*=json]'); input.files = d.files; input.dispatchEvent(new Event('change')); })()`);
  await until('key back', () => app.run(`chrome.storage.local.get('settings').then((d) => d.settings.keys.openai === 'sk-from-file')`));
  await until('card look back', () => app.run(`localStorage.getItem('card') === '{"look":"night"}'`));
  ok('restoring that file brings the keys and the card look back', true);
  await app.run(`chrome.storage.local.get('settings').then((d) => { delete d.settings.keys.openai; return chrome.storage.local.set(d); })`);
  await app.run(`localStorage.removeItem('card')`);
  await app.run(`location.hash = '#welcome'`);
  await until('welcome', () => app.run(`document.querySelectorAll('.steps li').length === 4`));
  await app.scheme('light');
  await app.shot('welcome.png');
  await app.run(`location.hash = '#words'`);
  await until('words again', () => app.run(`document.querySelectorAll('.wordlist li').length === 3`));
  await app.shot('mywords.png');
  await app.run(`location.hash = '#settings'`);
  await until('settings again', () => app.run(`document.querySelectorAll('.panel').length === 5`));
  await app.shot('settings.png');
  ok('settings are rows that line up, with a way to jump between parts', await app.run(`(() => { const rows = [...document.querySelectorAll('#set-video .set > input[type=checkbox]')]; const x = new Set(rows.map((i) => Math.round(i.getBoundingClientRect().left))); return rows.length === 8 && x.size === 1 && document.querySelectorAll('.jump .btn').length === 5; })()`));
  await app.run(`[...document.querySelectorAll('#set-video .seg button')].find((b) => b.dataset.value === 'always').click()`);
  await until('translation saved', () => app.run(`chrome.storage.local.get('prefs').then((d) => d.prefs.translation === 'always')`));
  ok('one press changes a choice and it is kept', await app.run(`document.querySelector('#set-video .seg button[data-value="always"]').getAttribute('aria-pressed') === 'true'`));
  await app.run(`[...document.querySelectorAll('#set-video .seg button')].find((b) => b.dataset.value === 'hover').click()`);
  await app.run(`document.querySelectorAll('.jump .btn')[4].click()`);
  await sleep(900);
  ok('a jump lands on its part, under the bar', await app.run(`(() => { const r = document.querySelector('#set-data').getBoundingClientRect(); const bar = document.querySelector('.jump').getBoundingClientRect(); return r.top < innerHeight && r.bottom <= innerHeight + 2 && bar.top === 0; })()`));
  await app.shot('settings-jump.png');
  await app.run(`window.scrollTo(0, 0)`);
  await app.run(`location.hash = '#home'`);
  await until('home again', () => app.run(`document.querySelectorAll('.tile').length === 4`));
  await app.run(`window.scrollTo(0, document.body.scrollHeight)`);
  await app.shot('home-bottom.png');
  const popup = await open(base + 'popup.html');
  await until('popup', () => popup.run(`document.querySelectorAll('.tiles div').length === 3`));
  await popup.shot('popup.png');
  ok('the popup fits without scrolling', await popup.run(`document.body.scrollHeight <= 600`));
  ok('popup and welcome page render', true);
  // hearing a word from the video, repeating a part, and chunks
  await page.front();
  ok('word times are taken from the automatic captions', requests.some((q) => q.includes('kind=asr')));
  const middle = (expression) => page.run(`(() => { const r = ${expression}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  await video('v.pause(); v.muted = true; v.currentTime = 1.5;');
  await sleep(500);
  await page.run(`${word('bakery')}.click()`);
  await page.run(`${O}.querySelector('.card .ib.hear').click()`);
  await until('word playing', () => page.run(`${O}.querySelector('.card').classList.contains('hearing')`));
  const during = await video('return [v.currentTime, v.muted]');
  ok('the speaker plays the word from the video at its real time, with sound', during[0] >= 2.9 && during[0] < 3.6 && !during[1]);
  await until('back', () => video('return v.paused && Math.abs(v.currentTime - 1.5) < 0.05'));
  ok('then puts the video back, mute included, with the card still open', await video('return v.muted') && await page.run(`!${O}.querySelector('.card').hidden && !${O}.querySelector('.card').classList.contains('hearing')`));
  await page.key('Escape', 'Escape');

  await video('v.muted = false; v.currentTime = 5.2; await v.play();');
  await until('line 2', () => page.run(`${O}.querySelector('.en').textContent.includes('fragrant')`));
  await page.run(`${P}.querySelector('nav button').click()`);
  await until('transcript tab', () => page.run(`!!${P}.querySelector('.lines li')`));
  await page.run(`${P}.querySelector('.lines li').setAttribute('data-kept', '1')`);
  await page.key('KeyR', 'r');
  await until('loop bar', () => page.run(`!${O}.querySelector('.loop').hidden && !!document.querySelector('.wt-loop')`));
  ok('R repeats the sentence, marked on the progress bar', await page.run(`${O}.querySelector('.times').textContent === '0:05.0 – 0:08.5'`));
  await until('two laps', () => page.run(`${O}.querySelector('.laps').textContent === '2×'`));
  ok('it keeps coming back to the start and counts the laps', await video('return v.currentTime >= 4.9 && v.currentTime < 8.6 && !v.paused'));
  ok('repeating does not rebuild the transcript each time', await page.run(`!!${P}.querySelector('.lines li[data-kept]')`));
  await page.run(`[...${O}.querySelectorAll('.loop .seg button')][0].click()`);
  ok('it can be slowed down', await video('return v.playbackRate === 0.5'));
  await page.run(`[...${O}.querySelectorAll('.loop .seg button')][2].click()`);
  await page.run(`${O}.querySelector('.handle.a').focus()`);
  await page.key('ArrowRight', 'ArrowRight');
  await until('nudged', () => page.run(`${O}.querySelector('.times').textContent.startsWith('0:05.5')`));
  ok('arrow keys move a handle by one word', true);
  await sleep(500);
  const [bx, by] = await middle(`${O}.querySelector('.handle.b')`);
  const [ax] = await middle(`${O}.querySelector('.handle.a')`);
  await page.mouse([[bx, by], [(ax + bx) / 2 + 10, by], [ax + (bx - ax) * 0.55, by]]);
  await until('shortened', () => page.run(`!${O}.querySelector('.times').textContent.endsWith('0:08.5')`));
  ok('a handle can be dragged, and playback goes on inside the new part', await video('return !v.paused'));
  console.log('part now:', await page.run(`${O}.querySelector('.times').textContent + ' | ' + ${O}.querySelector('.loop .btn').textContent`));
  await sleep(500);
  await page.shot('loop.png');
  await page.run(`${O}.querySelector('.loop .btn').click()`);
  await until('part saved', () => page.run(`${O}.querySelector('.loop .btn').disabled`));
  ok('the part being repeated can be saved', true);
  await page.run(`${O}.querySelector('.loop .ib:not(.ask)').click()`);
  ok('stopping puts the speed back and clears the marks', await video('return v.playbackRate === 1') && await page.run(`${O}.querySelector('.loop').hidden && !document.querySelector('.wt-loop')`));

  await video('v.pause(); v.currentTime = 9.3;');
  await until('line 3', () => page.run(`${O}.querySelector('.en').textContent.includes('queue')`));
  await sleep(400);
  const from = await middle(word('queue'));
  const to = await middle(word('before'));
  await page.mouse([from, [(from[0] + to[0]) / 2, from[1]], to]);
  await until('phrase loop', () => page.run(`!${O}.querySelector('.loop').hidden`));
  ok('dragging across words repeats that phrase and opens no card', await page.run(`${O}.querySelector('.card').hidden && ${O}.querySelectorAll('.tok.sel').length === 3`));
  await sleep(400);
  await page.shot('phrase.png');
  await page.run(`[...${O}.querySelectorAll('.loop .btn')].find((b) => b.textContent.includes('AI')).click()`);
  await until('the part explained', () => page.run(`!${O}.querySelector('.aipage').hidden && ${O}.querySelector('.aipage .ai-log').textContent.includes('تجريبية')`));
  ok('a selected part can be explained by AI', true);
  await sleep(200);
  await page.shot('phrase-ai.png');
  // shadowing the repeated part: listen, say it with the words, say it without them
  const shadow = `${O}.querySelector('.shadow')`;
  const main = () => page.key('Space', ' ');
  const stepIs = (i) => page.run(`[...${shadow}.querySelectorAll('.shadow-steps li')].findIndex((li) => li.classList.contains('now')) === ${i}`);
  await page.run(`${O}.querySelector('.loop .shadow-open').click()`);
  await until('the shadowing panel', () => page.run(`!${shadow}.hidden`));
  ok('shadowing opens on the repeated part, with the subtitles put away', await page.run(`${shadow}.querySelector('.shadow-text').textContent.trim() === 'queue outside before' && getComputedStyle(${O}.querySelector('.dock')).display === 'none' && ${O}.querySelector('.loop').hidden`));
  await sleep(350);
  await page.shot('shadow.png');
  const phase = () => page.run(`${shadow}.dataset.phase`);
  const hush = (on) => page.run(`document.documentElement.dataset.wtQuiet = '${on ? '1' : ''}'`);
  await main();
  await until('heard once', () => stepIs(1));
  ok('Space plays the part once, then says what comes next', await video('return v.paused') && await phase() === 'ready');
  await hush(true);
  await main();
  await until('the speaker first', async () => (await phase()) === 'playing');
  await main(); // pressing early must not throw the turn away
  await until('my turn', async () => (await phase()) === 'recording');
  ok('the speaker says it, then the screen says it is your turn', await page.run(`!!${shadow}.querySelector('.turn.you .meter') && !${shadow}.querySelector('.shadow-main').disabled`));
  await page.shot('shadow-turn.png');
  await sleep(3000);
  ok('the recording waits for you to begin', await phase() === 'recording');
  await hush(false);
  await until('heard', () => page.run(`!!${shadow}.querySelector('.turn.hearing')`));
  await sleep(700);
  await hush(true);
  await until('a take to compare', async () => (await phase()) === 'review');
  ok('and ends by itself once you go quiet', true);
  await hush(false);
  ok('what was said is recorded and set beside the speaker', await page.run(`${shadow}.querySelectorAll('.take').length === 2 && ${shadow}.querySelectorAll('.take.them .wave i').length > 10 && !!${shadow}.querySelector('.shadow-verdict').textContent`));
  await sleep(300);
  await page.shot('shadow-compare.png');
  await main();
  await until('the blind step', () => stepIs(2));
  ok('the third step hides the words, and offers to show them', await page.run(`${shadow}.querySelector('.shadow-text').classList.contains('hide') && getComputedStyle(${shadow}.querySelector('.reveal')).filter === 'none'`));
  await sleep(300);
  await page.shot('shadow-blind.png');
  await main();
  await until('my blind turn', async () => (await phase()) === 'recording');
  await sleep(600);
  await main(); // "done"
  await until('the blind take', () => page.run(`!!${shadow}.querySelector('.take.you .wave i')`));
  await main();
  await until('finished', () => page.run(`${shadow}.querySelectorAll('.shadow-steps li.past').length === 3`));
  await page.key('Escape', 'Escape');
  await until('shadowing closed', () => page.run(`${shadow}.hidden`));
  ok('Escape ends it and the subtitles come back', await page.run(`getComputedStyle(${O}.querySelector('.dock')).display !== 'none'`));
  // from the button on the sentence, with the video running: it stops there and stays
  await video('v.currentTime = 9.6; await v.play();');
  await until('the sentence up', () => page.run(`${O}.querySelector('.en').textContent.includes('queue')`));
  await page.hover(await middle(`${O}.querySelector('.en')`));
  await sleep(300);
  await page.mouse([await middle(`${O}.querySelector('.tools .ib:nth-child(4)')`)]);
  await until('shadowing from the sentence', () => page.run(`!${shadow}.hidden`));
  await page.hover([700, 700]); // the pointer goes elsewhere
  await sleep(1200);
  ok('the video waits at the start of that sentence', await video('return v.paused && v.currentTime > 8.5 && v.currentTime < 9.4'));
  await video('v.play().catch(() => {});');
  await sleep(500);
  ok('and does not run on while you practise', await video('return v.paused && v.currentTime < 10'));
  await page.key('Escape', 'Escape');
  await until('shadowing closed again', () => page.run(`${shadow}.hidden`));
  ok('closing it goes on watching', await until('playing again', () => video('return !v.paused')));
  await video('v.pause();');
  await page.mouse([from, [(from[0] + to[0]) / 2, from[1]], to]);
  await until('phrase loop again', () => page.run(`!${O}.querySelector('.loop').hidden`));
  await page.run(`${O}.querySelector('.loop .btn.glass:not(.shadow-open)').click()`);
  await until('phrase saved', () => page.run(`${O}.querySelector('.loop .btn.glass:not(.shadow-open)').disabled`));
  // (shadowing put the AI page away; ask again to see how Escape layers)
  await page.run(`[...${O}.querySelectorAll('.loop .btn')].find((b) => b.textContent.includes('AI')).click()`);
  await until('the part AI page again', () => page.run(`!${O}.querySelector('.aipage').hidden`));
  await page.key('Escape', 'Escape');
  await until('the part AI page closed', () => page.run(`${O}.querySelector('.aipage').hidden`));
  ok('Escape puts the AI page away first, and the repeat goes on', await page.run(`!${O}.querySelector('.loop').hidden`));
  await page.key('Escape', 'Escape');
  ok('Escape stops the repeat', await page.run(`${O}.querySelector('.loop').hidden`));
  await video('v.pause();');
  await page.key('KeyB', 'b');
  await until('sentence saved', () => page.run(`${O}.querySelector('.tools .ib:nth-child(3)').classList.contains('on')`));
  ok('B saves the whole sentence', true);
  // saved from outside the card: a small box offers the note, and holds the video while it is written in
  const jot = `${O}.querySelector('.jot')`;
  await until('the note offered', () => page.run(`!${jot}.hidden && Boolean(${jot}.querySelector('textarea'))`));
  await video('await v.play();');
  await page.run(`${jot}.querySelector('textarea').focus()`);
  ok('writing a note holds the video', await video('return v.paused'));
  await page.run(`(() => { const i = ${jot}.querySelector('textarea'); i.value = 'early in the morning '; i.dispatchEvent(new Event('input')); i.setSelectionRange(i.value.length, i.value.length); })()`);
  await page.key('KeyB', 'b');
  ok('letters typed in a note are not taken for shortcuts', await page.run(`${jot}.querySelector('textarea').value === 'early in the morning b'`));
  await sleep(300);
  await page.shot('note-jot.png');
  await page.key('Enter', 'Enter');
  await until('the note box gone', () => page.run(`${jot}.hidden`));
  ok('Enter keeps the note, closes the box and the video goes on', await until('going on', () => video('return !v.paused')));
  await video('v.pause();');
  await page.key('KeyB', 'b');
  await until('the note again', () => page.run(`!${jot}.hidden`));
  ok('saving it again brings the note back, to add to', await page.run(`${jot}.querySelector('textarea').value === 'early in the morning b'`));
  await page.key('Escape', 'Escape');
  ok('Escape puts the note box away', await page.run(`${jot}.hidden`));
  // Part of a sentence, from the word card: the word looked up is one end, the next word pressed is the other.
  await page.run(`${word('queue')}.click()`);
  await page.run(`${O}.querySelector('.card .part-start').click()`);
  await page.run(`${O}.querySelector('.card .pk:last-of-type').click()`);
  const part = await page.run(`[...${O}.querySelectorAll('.card .pk.on')].map((b) => b.textContent).join(' ').replace(/[,;:.!?]+$/, '')`);
  await page.shot('part-card.png');
  await page.run(`${O}.querySelector('.card .part-do .btn.primary').click()`);
  const partKept = () => app.run(`chrome.storage.local.get('words').then((d) => d.words.find((w) => w.chunk && w.word === ${JSON.stringify(part)}))`);
  await until('card part saved', partKept);
  await until('card part recorded', async () => (await partKept()).audio);
  ok('part of a sentence chosen in the card is saved with its sound', /^queue .+ \w+$/.test(part));
  await app.run(`WT.send({ type: 'deleteWord', word: ${JSON.stringify(part)} })`); // the checks after this count the phrases
  await page.key('Escape', 'Escape');
  await page.run(`{ const style = ${O}.querySelector('.tools').style; style.opacity = 1; style.transform = 'none'; }`);
  await sleep(700);
  await page.shot('tools.png');

  await app.front();
  await app.run(`location.hash = '#words'`);
  await until('chunks listed', () => app.run(`document.querySelectorAll('.wordlist .piece').length === 3`));
  ok('the three chunks are in My words', true);
  console.log('chunks:', await app.run(`[...document.querySelectorAll('.wordlist .piece')].map((e) => e.textContent).join(' / ')`));
  await app.shot('chunks.png');
  // As if their first card was learned long ago, so the rebuild card comes up.
  await app.run(`(async () => { const { words } = await chrome.storage.local.get('words'); const only = words.filter((w) => w.chunk);
    for (const w of only) Object.assign(w.cards.meaning, { state: 2, due: Date.now() + 90 * 86400000, stability: 90, difficulty: 5 });
    await chrome.storage.local.set({ words: only }); location.hash = '#home'; })()`);
  await sleep(500);
  await app.run(`location.hash = '#review'`);
  await until('rebuild card', () => app.run(`document.querySelector('.flashcard .sentence')?.textContent.includes('_')`));
  ok('a chunk is rebuilt from its first letters', true);
  await app.shot('chunk-front.png');
  await app.run(`document.querySelector('.flashcard .btn.primary').click()`);
  await until('chunk back', () => app.run(`document.querySelectorAll('.rate').length === 4 && !document.querySelector('.flashcard .sentence').textContent.includes('_')`));
  await app.shot('chunk-back.png');
  // themes
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { theme: 'sage', appearance: 'auto' } })`);
  await page.front();
  await video('v.pause(); v.playbackRate = 1; v.currentTime = 9.3;');
  await until('column for themes', () => page.run(`!!${P}?.querySelector('.panel')`));
  const hue = () => page.run(`[getComputedStyle(${P}.querySelector('.panel')).getPropertyValue('--accent'), getComputedStyle(${B}.querySelector('.wt')).color]`);
  const sage = await hue();
  await page.run(`if (${O}.querySelector('.menu').hidden) ${B}.querySelector('.wt').click()`);
  await until('swatches', () => page.run(`${O}.querySelectorAll('.menu .swatches button').length === 11`));
  await page.run(`${O}.querySelector('.menu .swatches [data-theme="ocean"]').click()`);
  await until('ocean', async () => (await hue())[0].includes('245'));
  const ocean = await hue();
  console.log('accent and button colour:', JSON.stringify(sage), '->', JSON.stringify(ocean));
  ok('a swatch in the menu recolours the column and the button', sage[0] !== ocean[0] && sage[1] !== ocean[1]);
  ok('the chosen swatch is marked', await page.run(`${O}.querySelector('.menu .swatches [data-theme="ocean"]').getAttribute('aria-pressed') === 'true'`));
  await sleep(300);
  await page.shot('t-ocean-menu.png');
  await page.run(`${B}.querySelector('.wt').click()`);
  for (const [name, mark] of [['lavender', '300'], ['rose', ' 5)'], ['sand', ' 70)']]) {
    await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { theme: '${name}' } })`);
    await page.front();
    await until(name, async () => (await hue())[0].includes(mark));
    await page.run(`${word('sunrise')}.click()`);
    await sleep(500);
    await page.shot('t-' + name + '.png');
    await page.key('Escape', 'Escape');
  }
  ok('every theme reaches the video page', true);
  // pointing at words, including the one being spoken
  await video('v.currentTime = 9.3;');
  await sleep(300);
  for (const w of ['queue', 'sunrise', 'customers']) {
    const [x, y] = await page.run(`(() => { const r = ${word(w)}.getBoundingClientRect(); return [r.left + r.width / 2, r.bottom - 8]; })()`);
    await page.run(`0`);
    await page.hover([x, y]);
    await sleep(300);
    const style = await page.run(`(() => { const s = getComputedStyle(${word(w)}); return [s.backgroundColor, s.color, s.textShadow]; })()`);
    ok('hovering "' + w + '" gives dark letters on white, no shadow', style[0] === 'rgb(255, 255, 255)' && style[1] === 'rgb(17, 17, 17)' && style[2] === 'none');
    await page.shot('t-hover-' + w + '.png');
  }
  await page.hover([1200, 700]);
  // Fullscreen: the pointer is left resting, YouTube hides its controls and the line slides down under it.
  const controls = async (shown) => { await page.run(`document.querySelector('#movie_player').classList.toggle('ytp-autohide', ${!shown})`); await sleep(700); };
  const chip = (w) => page.run(`getComputedStyle(${word(w)}).backgroundColor === 'rgb(255, 255, 255)'`);
  const wordAt = (w) => page.run(`(() => { const r = ${word(w)}.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
  await video('v.currentTime = 9.3; await v.play();');
  await controls(false);
  const resting = await wordAt('sunrise');
  await controls(true);
  await page.hover(resting);
  await video('v.currentTime = 9.3; await v.play();');
  await controls(false);
  ok('a line that slides under a resting pointer does not pause the video', await video('return !v.paused'));
  ok('or light up the word it lands on', !(await chip('sunrise')));
  await page.hover([resting[0] + 2, resting[1]]);
  await sleep(300);
  ok('moving the pointer there does both', await video('return v.paused') && await chip('sunrise'));
  await controls(true);
  ok('and the controls pushing the line away again does not restart the video', await video('return v.paused'));
  await page.hover([1200, 700]);
  await until('playing again', () => video('return !v.paused'));
  ok('it plays again once the pointer is moved away', true);
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { appearance: 'dark' } })`);
  await page.front();
  await until('dark column', () => page.run(`document.querySelector('#wordtrail-panel').classList.contains('dark')`));
  ok('Dark darkens the column even on a light YouTube', true);
  await sleep(400);
  await page.shot('t-dark-column.png');
  await app.front();
  await app.scheme('light');
  await app.run(`location.hash = '#settings'`);
  await until('theme panel', () => app.run(`document.querySelectorAll('.panel .swatches button').length === 11 && document.documentElement.classList.contains('dark')`));
  await app.run(`document.querySelector('.panel .swatches [data-theme="lavender"]').click()`);
  await until('lavender page', () => app.run(`getComputedStyle(document.documentElement).getPropertyValue('--accent').includes('300') && document.querySelector('.swatches [data-theme="lavender"]').getAttribute('aria-pressed') === 'true'`));
  ok('the settings page picks the theme too', true);
  await sleep(300);
  await app.shot('t-settings-dark.png');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { appearance: 'light', theme: 'sage' } })`);
  await until('light page', () => app.run(`!document.documentElement.classList.contains('dark') && getComputedStyle(document.documentElement).getPropertyValue('--accent').includes('170')`));
  ok('Light and the theme apply to open pages at once', true);
  await sleep(500);
  await app.shot('t-settings-light.png');
  await app.run(`location.hash = '#home'`);
  await until('home tiles', () => app.run(`document.querySelectorAll('.tile').length === 4`));
  await sleep(300);
  await app.shot('t-home.png');
  const pop = await open(base + 'popup.html');
  await until('popup swatches', () => pop.run(`document.querySelectorAll('.swatches button').length === 11`));
  await pop.shot('t-popup.png');
  ok('the popup has the picker', true);
  ok('the popup has no dropdowns, only segmented buttons', await pop.run(`!document.querySelector('select') && document.querySelectorAll('.seg').length >= 3`));
  await pop.run(`[...document.querySelectorAll('.seg button')][1].click()`);
  await until('study picked', () => pop.run(`[...document.querySelectorAll('.seg button')][1].getAttribute('aria-pressed') === 'true'`));
  ok('a segment changes the setting', true);
  await pop.shot('t-popup.png');
  await pop.run(`[...document.querySelectorAll('.seg button')][0].click()`);
  await app.front();
  await app.run(`location.hash = '#settings'`);
  await until('settings selects', () => app.run(`!!document.querySelector('select')`));
  ok('settings dropdowns are drawn by the page', await app.run(`CSS.supports('appearance', 'base-select') && getComputedStyle(document.querySelector('select')).appearance === 'base-select'`));
  await app.run(`document.querySelector('#set-general select').showPicker()`);
  await sleep(400);
  await app.shot('t-menu.png');
  // ---- history, habit and the day card ----
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { theme: 'sage', appearance: 'light', help: 'ar', goal: 10 } })`);
  const record = await until('history recorded', () => app.run(`chrome.storage.local.get('watch').then((d) => d.watch?.['${TODAY}']?.abc || null)`));
  console.log('recorded today:', JSON.stringify(record));
  ok('the video watched is recorded under today, with its name, channel and time', record.seconds >= 10 && record.title.startsWith('How a small bakery') && record.channel === 'Slow English');
  await app.run(`(async () => {
    const { days, watch } = await chrome.storage.local.get(['days', 'watch']);
    const names = ['Ten habits of people who speak clearly', 'A slow walk through Lisbon', 'Why we forget new words', 'Cooking rice the simple way', 'Small talk at work'];
    for (let back = 1; back <= 150; back++) {
      if (back % 9 === 4 || (back > 40 && back % 3 !== 0)) continue;
      const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() - back);
      const key = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const seconds = 240 + ((back * 137) % 1100);
      days[key] = { watched: seconds, reviewed: back % 4 ? back % 17 : 0, saved: back % 5 === 0 ? 2 : 0 };
      if (back < 12) watch[key] = { ['v' + back]: { seconds, title: names[back % 5], channel: 'Easy English', first: 1, last: back, at: 30 } };
    }
    watch['${TODAY}'].xyz = { seconds: 420, title: 'Morning routine of a baker in a mountain village', channel: 'Easy English', first: 1, last: 1, at: 0 };
    days['${TODAY}'].watched += 420;
    await chrome.storage.local.set({ days, watch });
  })()`);
  await app.front();
  await app.scheme('light');
  await cdp('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: join(shots, 'downloads') });
  await app.run(`location.hash = '#history'`);
  await until('history page', () => app.run(`!!document.querySelector('.habit') && document.querySelectorAll('.year button').length > 360 && document.querySelectorAll('.week .chip').length === 7 && document.querySelectorAll('.videos li').length === 2`));
  ok('the history page shows the habit, the year, the week and today’s videos', true);
  await until('pictures', () => app.run(`[...document.querySelectorAll('.thumb img')].every((i) => i.complete && i.naturalWidth === 640 && i.src.includes('hq720'))`));
  ok('thumbnails fall back from the biggest size to the next sharp one', true);
  await sleep(1300);
  // The numbers run up to their value: they must get there, and never pass below zero on the way.
  const figures = await app.run(`[...document.querySelectorAll('.stats .stat strong')].map((n) => n.textContent)`);
  ok('the history numbers end on their real values', figures.every((n) => /^\d+$/.test(n)) && figures.some((n) => n === '2'));
  await app.shot('h-history.png');
  await app.run(`window.scrollTo(0, 520)`); await sleep(500); await app.shot('h-year.png');
  await app.run(`window.scrollTo(0, document.body.scrollHeight)`); await sleep(500); await app.shot('h-day.png');
  await app.run(`window.scrollTo(0, 0)`);
  const strength = () => app.run(`document.querySelector('.strength .big strong').textContent`);
  const at10 = await strength();
  await app.run(`document.querySelector('.goal [data-goal="30"]').click()`);
  await until('goal', () => app.run(`document.querySelector('.goal [data-goal="30"]').getAttribute('aria-pressed') === 'true'`));
  await sleep(800);
  const at30 = await strength();
  console.log('habit strength at a 10 and 30 minute goal:', at10, at30);
  ok('a bigger goal gives a lower strength for the same watching', Number(at30) < Number(at10));
  await app.run(`document.querySelector('.goal [data-goal="10"]').click()`);
  await sleep(400);
  await app.run(`document.querySelector('.year [data-day="${EARLIER}"]').click()`);
  await until('other day', () => app.run(`location.hash === '#history/${EARLIER}' && document.querySelectorAll('.videos li').length === 1 && document.querySelector('.week .chip.on').dataset.day === '${EARLIER}'`));
  ok('a day in the year opens its own history', true);
  await app.run(`document.querySelector('.year [data-day="${TODAY}"]').click()`);
  await until('today again', () => app.run(`document.querySelectorAll('.videos li').length === 2`));
  const dayTotal = () => app.run(`chrome.storage.local.get('days').then((d) => d.days['${TODAY}'].watched)`);
  const before = await dayTotal();
  await app.run(`document.querySelectorAll('.videos li')[1].querySelector('.forget').click()`);
  ok('removing asks a second time', await app.run(`document.querySelectorAll('.videos li').length === 2 && !!document.querySelector('.forget.armed')`));
  await app.run(`document.querySelector('.forget.armed').click()`);
  await until('forgotten', () => app.run(`document.querySelectorAll('.videos li').length === 1`));
  ok('and takes the video and its time out of the day', (await dayTotal()) < before);

  await app.run(`document.querySelector('.day .make').click()`);
  const ready = (start) => until('card ' + start, () => app.run(`document.querySelector('.share canvas')?.dataset.ready?.startsWith('${start}') || false`));
  await ready('full-sage-false');
  const save = async (name) => writeFileSync(join(shots, name), Buffer.from((await app.run(`document.querySelector('.share canvas').toDataURL('image/png')`)).split(',')[1], 'base64'));
  const size = () => app.run(`[document.querySelector('.share canvas').width, document.querySelector('.share canvas').height].join('x')`);
  const made = () => app.run(`(() => { const c = document.querySelector('.share canvas'); return { w: c.width, h: c.height, sections: c.dataset.sections.split(','), shown: JSON.parse(c.dataset.shown), total: JSON.parse(c.dataset.total) }; })()`);
  const pick = (value) => app.run(`document.querySelector('.share [data-value="${value}"]').click()`);
  const full = await made();
  ok('the card opens at full length with nothing cut', full.w === 1080 && full.h >= 1080 && Object.entries(full.shown).every(([id, n]) => n === full.total[id]));
  await sleep(500);
  await save('c-full.png');
  await app.shot('h-share.png');
  await pick('post'); await ready('post'); await save('c-post.png');
  ok('post size', (await size()) === '1080x1350');
  await pick('story'); await ready('story'); await save('c-story.png');
  ok('story size', (await size()) === '1080x1920');
  await pick('square'); await ready('square'); await save('c-square.png');
  ok('square size', (await size()) === '1080x1080');
  await pick('full'); await pick('true'); await app.run(`document.querySelector('.share .swatches [data-theme="lavender"]').click()`);
  await ready('full-lavender-true'); await save('c-dark.png');
  ok('the card has its own light, dark and theme', true);
  await app.run(`document.querySelector('.share .save').click()`);
  await until('downloaded', () => existsSync(join(shots, 'downloads', `wordtrail-${TODAY}.png`)));
  ok('Save image downloads the picture', true);
  await sleep(300);
  const png = readFileSync(join(shots, 'downloads', `wordtrail-${TODAY}.png`));
  ok('at twice the size of the preview, so it stays sharp', png.readUInt32BE(16) === 2160);
  ok('every look is offered as a small picture of this day', await until('previews', () => app.run(`document.querySelectorAll('.share .looks canvas[data-drawn]').length === 7`)));

  // ---- the looks of the card, and a photo of one's own behind it ----
  const drawn = (what, value) => until(`card ${what} ${value}`, () => app.run(`document.querySelector('.share canvas').dataset.${what} === '${value}'`));
  await pick('glass'); await drawn('look', 'glass'); await sleep(500); await save('c-glass.png');
  await app.run(`(async () => {
    const paper = new OffscreenCanvas(900, 1200); const g = paper.getContext('2d');
    g.fillStyle = 'tomato'; g.fillRect(0, 0, 900, 1200);
    const files = new DataTransfer(); files.items.add(new File([await paper.convertToBlob()], 'me.png', { type: 'image/png' }));
    const input = document.querySelector('.share .photo-file'); input.files = files.files; input.dispatchEvent(new Event('change'));
  })()`);
  await drawn('picture', 'own');
  ok('a photo of one’s own goes behind the card and stays on the device', await app.run(`localStorage.getItem('card-photo').startsWith('data:image/jpeg')`));
  const corner = () => app.run(`(() => { const [r, g, b] = document.querySelector('.share canvas').getContext('2d').getImageData(540, 320, 1, 1).data; return r > g + 40 && r > b + 40; })()`);
  ok('and it is really there on the picture', await corner());
  await pick('night'); await drawn('look', 'night'); await sleep(500); await save('c-night.png');
  await pick('magazine'); await drawn('look', 'magazine'); await sleep(500); await save('c-photo.png');
  for (const look of ['trail', 'receipt', 'bento', 'poster']) { await pick(look); await drawn('look', look); await sleep(400); await save(`c-${look}.png`); }
  ok('all seven looks draw', true);
  await pick('magazine'); await drawn('look', 'magazine');
  await app.run(`(() => { const hue = document.querySelector('.share input.hue'); hue.value = 200; hue.dispatchEvent(new Event('input')); })()`);
  await until('any hue', () => app.run(`JSON.parse(localStorage.getItem('card')).tint === 'h:200'`));
  await app.run(`document.querySelector('.share .own-colour').click()`);
  ok('any colour can be chosen, and the look’s own taken back', await app.run(`JSON.parse(localStorage.getItem('card')).tint === ''`));
  await app.run(`document.querySelector('.share .remove-photo').click()`);
  await until('photo gone', () => app.run(`document.querySelector('.share canvas').dataset.picture !== 'own'`));
  ok('the photo can be taken away again', await app.run(`localStorage.getItem('card-photo') === null`));
  await pick('true');
  await app.key('Escape', 'Escape');
  ok('Escape closes the card', await until('closed', () => app.run(`!document.querySelector('.share-back')`)));

  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'en', appearance: 'dark' } })`);
  await until('english history', () => app.run(`document.documentElement.lang === 'en' && document.querySelector('.habit h2')?.textContent === 'Your habit'`));
  await sleep(1200);
  await app.shot('h-history-en.png');
  const again = await open(base + 'app.html#history/today/card');
  await until('card from the popup address', () => again.run(`!!document.querySelector('.share canvas')?.dataset.ready`));
  ok('the popup’s address opens today’s card directly', true);
  writeFileSync(join(shots, 'c-english.png'), Buffer.from((await again.run(`document.querySelector('.share canvas').toDataURL('image/png')`)).split(',')[1], 'base64'));
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', appearance: 'auto' } })`);
  await app.run(`location.hash = '#home'`);
  await until('home again', () => app.run(`document.documentElement.lang === 'ar' && !!document.querySelector('.today a[href="#history/today/card"]') && document.querySelectorAll('.year button').length > 360`));
  await sleep(1500);
  await app.run(`window.scrollTo(0, document.body.scrollHeight)`); await sleep(500); await app.shot('h-home.png');
  await app.run(`document.querySelector('.year [data-day="${EARLIER}"]').click()`);
  await until('from home to a day', () => app.run(`location.hash === '#history/${EARLIER}' && document.querySelectorAll('.videos li').length === 1`));
  ok('a day in the home page’s year opens its history', true);
  // ---- levels ----
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', appearance: 'light', tested: false, level: 'A2' } })`);
  await app.scheme('light');
  await app.run(`location.hash = '#home'`);
  await until('invite', () => app.run(`!!document.querySelector('.invite a[href="#level/test"]')`));
  ok('the home page asks for the level test until it is taken', true);
  await app.run(`window.scrollTo(0, 0)`); await sleep(600); await app.shot('l-home.png');
  await app.run(`document.querySelector('.invite a').click()`);
  await until('test', () => app.run(`!!document.querySelector('.ask-word')`));
  await sleep(500);
  await app.shot('l-test.png');
  // answer as someone who knows the words up to B1
  let asked = 0;
  while (await app.run(`!!document.querySelector('.ask-word')`)) {
    const word = await app.run(`document.querySelector('.ask-word').textContent`);
    await app.run(`(() => { const level = WT.subs.levelOf(${JSON.stringify(word)}); document.querySelector(level && level <= 3 ? '.test .yes' : '.test .no').click(); })()`);
    asked++;
    await until('next question', () => app.run(`document.querySelector('.ask-word')?.textContent !== ${JSON.stringify(word)}`));
  }
  await until('result', () => app.run(`document.querySelector('.test.result h1')?.textContent === 'B1'`));
  ok('the test asks 50 words and finds the level', asked === 50);
  await sleep(600);
  await app.shot('l-result.png');
  const kept = await app.run(`chrome.storage.local.get(['prefs', 'placement']).then((d) => [d.prefs.level, d.prefs.tested, d.placement.level].join())`);
  ok('the result is kept and becomes the level', kept === 'B1,true,B1');
  await app.run(`document.querySelector('.test.result a[href="#level"]').click()`);
  await until('my level', () => app.run(`document.querySelectorAll('.nextlist li').length === 10 && document.querySelector('.upcoming h2').textContent.includes('B2')`));
  ok('my level lists ten words of the next level with their meanings', await app.run(`[...document.querySelectorAll('.nextlist span')].filter((s) => s.textContent).length >= 5`));
  await sleep(600);
  await app.shot('l-level.png');
  await app.shot('l-level.png');
  const first = await app.run(`document.querySelector('.nextlist li').dataset.word`);
  await app.run(`document.querySelector('.nextlist li .btn').click()`);
  await until('known', () => app.run(`document.querySelector('.nextlist li').dataset.word !== ${JSON.stringify(first)}`));
  ok('“I know it” takes the word off the list', await app.run(`chrome.storage.local.get('marks').then((d) => d.marks[${JSON.stringify(first)}] === 'known')`));
  const count = () => app.run(`chrome.storage.local.get('words').then((d) => d.words.length)`);
  const listed = await app.run(`[...document.querySelectorAll('.nextlist li')].map((li) => li.dataset.word).join()`);
  const had = await count();
  await app.run(`document.querySelector('.upcoming .btn.primary').click()`);
  await until('added', () => app.run(`document.querySelector('.upcoming .note')?.textContent.includes('10')`));
  ok('the words added are the ones that were listed', await app.run(`chrome.storage.local.get('words').then((d) => d.words.slice(0, 10).map((w) => w.word).join())`) === listed);
  ok('ten words go to review, with a meaning on each card', (await count()) === had + 10 && await app.run(`chrome.storage.local.get('words').then((d) => d.words.slice(0, 10).every((w) => !w.sentence && (w.card.definition || w.card.meaning)))`));
  await app.run(`window.scrollTo(0, document.body.scrollHeight)`); await sleep(500); await app.shot('l-added.png');
  await app.front();
  await app.run(`document.querySelector('nav .ask').click()`);
  await until('free question', async () => (await app.run(`navigator.clipboard.readText()`)).includes('My question') || (await app.run(`navigator.clipboard.readText()`)).includes('سؤالي'));
  ok('every page has a button for a question of your own, with your words in it', /Words I am learning now: |كلمات بتعلّمها دلوقتي: /.test(await app.run(`navigator.clipboard.readText()`)));
  ok('and the next words each have one', await app.run(`[...document.querySelectorAll('.nextlist li')].every((li) => li.querySelector('.ask'))`));
  await app.run(`(() => { window.__played = []; const play = HTMLMediaElement.prototype.play; HTMLMediaElement.prototype.play = function () { window.__played.push(this.src.slice(0, 5)); return play.call(this); }; })()`);
  const spoken = await app.run(`(() => { const li = document.querySelector('.nextlist li'); li.querySelector('.ib').click(); return li.dataset.word; })()`);
  await until('recording played', () => app.run(`window.__played.includes('blob:')`));
  ok('the speaker on a list word plays a person’s recording', await app.run(`chrome.storage.local.get(${JSON.stringify('say:' + spoken)}).then((d) => d[${JSON.stringify('say:' + spoken)}]?.startsWith('data:audio/wav;base64,'))`));
  await app.run(`document.querySelector('[data-target="C1"]').click()`);
  await until('goal', () => app.run(`document.querySelectorAll('.ladder li').length === 5`));
  ok('the goal level changes the road shown', true);
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { appearance: 'auto', target: 'B2' } })`);
  // ---- tense focus ----
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'en', appearance: 'auto', mode: 'watch', focus: '', theme: 'sage' } })`);
  await page.front();
  // from a long silence, where no sentence is showing, moving while paused must still bring one up
  await video('v.playbackRate = 1; v.currentTime = 30; await v.play();');
  await sleep(700);
  await video('v.pause(); v.playbackRate = 1; v.currentTime = 1.2;');
  await until('first line again', () => page.run(`${O}.querySelector('.en').textContent.includes('small bakery') && !${O}.querySelector('.en').textContent.includes('___')`));
  const quiz = `${O}.querySelector('.quiz')`;
  const openMenu = () => page.run(`if (${O}.querySelector('.menu').hidden) ${B}.querySelector('.wt').click()`);
  const closeMenu = () => page.run(`if (!${O}.querySelector('.menu').hidden) ${B}.querySelector('.wt').click()`);
  const tenseChip = (name) => page.run(`${O}.querySelector('.menu .tense-picks [data-tense="${name}"]').click()`);
  await openMenu();
  await tenseChip('presentSimple');
  await until('verb marked', () => page.run(`${O}.querySelector('.tok.vt')?.textContent.startsWith('runs') || false`));
  ok('the chosen tense is marked on the verb in the sentence', await page.run(`${O}.querySelectorAll('.tok.vt').length === 1`));
  await sleep(300);
  await page.shot('focus-menu.png');
  await closeMenu();
  await video('await v.play();');
  await until('question', () => page.run(`!${quiz}.hidden`));
  ok('at the end of the sentence the video waits and asks what was meant', await video('return v.paused && v.currentTime < 4.8') && await page.run(`${quiz}.querySelectorAll('.option').length === 2`));
  await sleep(400);
  await page.shot('focus-ask.png');
  await page.run(`[...${quiz}.querySelectorAll('.option')].find((o) => o.textContent.includes('regularly')).click()`);
  await until('structure', () => page.run(`${quiz}.querySelector('.parts') !== null`));
  ok('the answer shows the structure and a time line', await page.run(`${quiz}.querySelector('.parts small').textContent === 'verb + s' && !!${quiz}.querySelector('.timeline .now') && ${quiz}.querySelector('.verdict').classList.contains('good')`));
  await sleep(400);
  await page.shot('focus-answer.png');
  ok('the answer is read without scrolling', await page.run(`${quiz}.scrollHeight <= ${quiz}.clientHeight + 1`));
  const met = () => app.run(`chrome.storage.local.get('focus').then((d) => d.focus || null)`);
  await until('recorded', async () => (await met())?.stats.presentSimple?.right === 1);
  await page.run(`${quiz}.querySelector('.btn.primary').click()`);
  ok('Continue plays on', await video('return !v.paused') && await page.run(`${quiz}.hidden`));
  await video('v.currentTime = 7.6;');
  await until('line 2 passed', () => video('return v.currentTime > 8.8'));
  ok('it does not ask again so soon', await page.run(`${quiz}.hidden`));
  await video('v.pause(); v.currentTime = 5.2;');
  await openMenu();
  await tenseChip('presentPerfect'); // a new choice starts counting again
  await closeMenu();
  await until('line 2 marked', () => page.run(`${O}.querySelector('.tok.vt')?.textContent.startsWith('smells') || false`));
  await video('await v.play();');
  await until('second question', () => page.run(`!${quiz}.hidden`));
  await page.run(`[...${quiz}.querySelectorAll('.option')].find((o) => o.textContent.includes('still counts')).click()`);
  await until('wrong answer', () => page.run(`!!${quiz}.querySelector('.verdict:not(.good)')`));
  await until('kept', () => app.run(`chrome.storage.local.get('words').then((d) => d.words.some((w) => w.tense?.name === 'presentSimple' && w.chunk))`));
  ok('a sentence answered wrongly goes to review by itself', true);
  await page.run(`${quiz}.querySelector('header .ib').click()`);
  await page.run(`[...${P}.querySelectorAll('nav button')].at(-1).click()`);
  await page.run(`[...${P}.querySelectorAll('.choice')][0].click()`);
  await until('met list', () => page.run(`${P}.querySelectorAll('.met li').length === 2`));
  ok('the sentences met are collected under their tense', await page.run(`[...${P}.querySelectorAll('h3')].at(-1).textContent.includes('1 of 2') && ${P}.querySelectorAll('.met mark').length === 2`));
  await sleep(400);
  await page.shot('focus-list.png');
  await app.front();
  await app.run(`location.hash = '#home'`);
  await app.run(`(async () => { const { words } = await chrome.storage.local.get('words'); const only = words.filter((w) => w.tense);
    for (const w of only) Object.assign(w.cards.meaning, { state: 2, due: Date.now() + 90 * 86400000, stability: 90, difficulty: 5 });
    await chrome.storage.local.set({ words: only }); })()`);
  await sleep(500);
  await app.run(`location.hash = '#review'`);
  await until('form card', () => app.run(`document.querySelector('.flashcard .sentence')?.textContent.includes('___') || false`));
  ok('in review the verb is left out, with its dictionary form as the cue', await app.run(`document.querySelector('.flashcard .sentence').textContent === 'The fragrant bread ___ wonderful every morning. (smell)'`));
  await app.shot('focus-review.png');
  await app.run(`document.querySelector('.flashcard .btn.primary').click()`);
  await until('form answer', () => app.run(`document.querySelector('.flashcard').textContent.includes('Present simple')`));
  await app.shot('focus-review-back.png');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', focus: '' } })`);
  // ---- films and series ----
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'en', appearance: 'light', theme: 'sage' } })`);
  await app.front();
  await app.run(`location.hash = '#screen'`);
  const onDay = (key) => app.run(`chrome.storage.local.get(['watch', 'days']).then((d) => [d.watch?.['${key}'] || {}, d.days?.['${key}']?.watched || 0])`);
  const typeIn = (selector, value) => app.run(`(() => { const i = document.querySelector('${selector}'); i.value = '${value}'; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
  const press = (selector) => app.run(`document.querySelector('${selector}').click()`);
  await until('films page', () => app.run(`!!document.querySelector('#screen-search') && !!document.querySelector('.note-card')`));
  ok('the page says which keys are needed before anything is searched', await app.run(`document.querySelectorAll('.sources li').length === 3 && !!document.querySelector('.sources a[href="https://www.themoviedb.org/settings/api"]')`));
  await app.shot('sc-empty.png');
  await typeIn('#screen-search', 'slow');
  await until('series found', () => app.run(`document.querySelectorAll('.tile-show').length === 3`));
  ok('series are found with no key at all', true);
  await sleep(700);
  await app.shot('sc-results.png');
  const [, startedAt] = await onDay(TODAY);
  await press('.tile-show');
  await until('episodes', () => app.run(`document.querySelectorAll('.episode').length === 4`));
  ok('the first episode is already picked, and episodes not yet shown are left out', await app.run(`document.querySelectorAll('.episode[aria-checked="true"]').length === 1 && document.querySelectorAll('.seasons button').length === 2`));
  await app.run(`document.querySelectorAll('.episode')[1].click()`);
  ok('the bar adds up what is picked', await app.run(`document.querySelector('.addbar .sum').textContent === '2 episodes · 48 min'`));
  await sleep(500);
  await app.shot('sc-series.png');
  await press('.addbar .btn.primary');
  await until('added', async () => (await onDay(TODAY))[0]['e-z-1-1-2']);
  await sleep(250);
  await app.shot('sc-flying.png');
  ok('both episodes join today with their running time', (await onDay(TODAY))[1] === startedAt + 48 * 60);
  await until('marked', () => app.run(`document.querySelector('.toast.show') !== null && document.querySelectorAll('.episode .had').length === 2 && document.querySelector('.episode[aria-checked="true"] b').textContent === '3'`));
  ok('they are marked as added and the next one is ready', true);
  await app.run(`history.back()`);
  await until('back to the results', () => app.run(`document.querySelectorAll('.tile-show').length === 3`));
  ok('Back returns to what was searched', true);
  await typeIn('#screen-search', '');
  await until('shelf', () => app.run(`document.querySelector('.next:not(:disabled)')?.textContent === 'Add S1 E3' || false`));
  ok('the shelf offers the next episode', true);
  await sleep(600);
  await app.shot('sc-shelf.png');
  await press('.next');
  await until('one more', async () => (await onDay(TODAY))[0]['e-z-1-1-3']);
  ok('one press adds it', (await onDay(TODAY))[1] === startedAt + 72 * 60);
  // films need a key
  await press('.screen .hero .btn');
  const giveKey = (value) => app.run(`(() => { const row = document.querySelector('.sources li[data-source="tmdb"]'); row.querySelector('input').value = '${value}'; row.querySelector('form').requestSubmit(); })()`);
  await giveKey('wrong');
  await until('refused', () => app.run(`document.querySelector('.sources li[data-source="tmdb"] .error') !== null`));
  ok('a wrong key is refused with the reason', true);
  await giveKey('good-key');
  await until('connected', () => app.run(`document.querySelector('.sources li[data-source="tmdb"] .status.on') !== null`));
  ok('a good key connects', await app.run(`chrome.storage.local.get('screenKeys').then((d) => d.screenKeys.tmdb === 'good-key')`));
  await sleep(500);
  await app.shot('sc-sources.png');
  await app.run(`window.scrollTo(0, 0)`);
  await typeIn('#screen-search', 'walk');
  await until('film found', () => app.run(`document.querySelectorAll('.tile-show').length === 1 && document.querySelector('.tile-show strong').textContent === 'The Long Walk Home'`));
  await press('.tile-show');
  await until('film length', () => app.run(`document.querySelector('#screen-minutes')?.value === '118'`));
  await press('.when [data-date="yesterday"]');
  await sleep(500);
  await app.shot('sc-film.png');
  const yesterday = dayKey(1);
  const [, held] = await onDay(yesterday);
  await press('.addbar .btn.primary');
  await until('film added', async () => (await onDay(yesterday))[0]['m-t-7']);
  ok('a film is added to the day chosen', (await onDay(yesterday))[1] === held + 118 * 60);
  await until('undo offered', () => app.run(`!!document.querySelector('.toast.show .btn')`));
  await press('.toast .btn');
  await until('undone', async () => !(await onDay(yesterday))[0]['m-t-7']);
  ok('Undo takes it out again', (await onDay(yesterday))[1] === held);
  await app.size(420, 860);
  await sleep(400);
  await app.shot('sc-narrow.png');
  await app.size(1320, 900);
  await press('.addbar .btn.primary');
  await until('film added again', async () => (await onDay(yesterday))[0]['m-t-7']);
  await app.run(`location.hash = '#history/today'`);
  await until('history posters', () => app.run(`document.querySelectorAll('.videos .thumb.poster').length === 3`));
  ok('the history shows them with their posters', true);
  await app.run(`document.querySelector('.day').scrollIntoView()`);
  await sleep(900);
  await app.shot('sc-history.png');
  await app.run(`document.querySelector('.day .make').click()`);
  await until('day card', () => app.run(`!!document.querySelector('.share canvas')?.dataset.ready`));
  await sleep(500);
  writeFileSync(join(shots, 'sc-card.png'), Buffer.from((await app.run(`document.querySelector('.share canvas').toDataURL('image/png')`)).split(',')[1], 'base64'));
  await app.key('Escape', 'Escape');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', appearance: 'dark' } })`);
  await sleep(600);
  await app.run(`location.hash = '#screen'`);
  await until('search box', () => app.run(`document.documentElement.dir === 'rtl' && !!document.querySelector('#screen-search')`));
  await typeIn('#screen-search', '');
  await until('arabic shelf', () => app.run(`document.documentElement.dir === 'rtl' && document.querySelectorAll('.shelved').length === 2`));
  await sleep(900);
  await app.shot('sc-dark-ar.png');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { appearance: 'auto' } })`);

  // ---- the day card on a busy day ----
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', appearance: 'light', theme: 'sage' } })`);
  await app.run(`(async () => {
    const day = '${TODAY}';
    const s = await chrome.storage.local.get(['watch', 'days', 'words', 'log', 'focus']);
    const list = (s.watch[day] ||= {});
    const titles = ['How a small bakery starts its day, before the whole town wakes up', 'Why we sleep', 'A walk through an old market in Cairo', 'Five habits of calm people', 'أسهل طريقة تفهم الـ present perfect', 'The story of coffee'];
    titles.forEach((title, i) => { list['vid' + i] = { seconds: 300 + i * 90, first: 1, last: 2, at: 0, title, channel: i % 2 ? 'Slow English' : 'Daily Life' }; });
    const poster = (n) => '${origin}/thumb/' + n + '.jpg';
    list['m-t-7'] = { seconds: 7080, first: 1, last: 2, at: 0, title: 'The Long Walk Home', channel: '2019', media: { kind: 'film', source: 'tmdb', id: '7', poster: poster('wwww') } };
    for (const [n, name] of [['8', 'Bread and Salt'], ['9', 'A Quiet Harbour']]) list['m-t-' + n] = { seconds: 5400, first: 1, last: 2, at: 0, title: name, channel: '', media: { kind: 'film', source: 'tmdb', id: n, poster: poster('p' + n) } };
    s.days[day].watched = Object.values(list).reduce((a, v) => a + v.seconds, 0);
    const now = Date.now();
    const words = [['queue', 'طابور', 'a line of people who wait'], ['crowded', 'زحمة', 'full of people'], ['bake', 'يخبز', 'to cook in an oven'], ['harbour', 'ميناء', 'where boats stay'], ['rush', 'يستعجل', 'to move fast'], ['quiet', 'هادي', 'with little noise'], ['habit', 'عادة', 'what you do often'], ['flour', 'دقيق', 'powder for bread'], ['neighbour', 'جار', 'who lives next to you'], ['enough', 'كفاية', 'as much as needed']];
    s.words = [...words.map(([word, meaning, definition]) => ({ word, sentence: '', translation: '', url: '', created: now, card: { meaning, definition } })),
      { word: 'She has been waiting in the queue since seven o’clock this morning.', chunk: true, sentence: '', translation: 'هي مستنية في الطابور من الساعة سبعة الصبح.', url: '', created: now, card: null },
      { word: 'We never open before the bread is ready.', chunk: true, sentence: '', translation: 'عمرنا ما بنفتح قبل ما العيش يجهز.', url: '', created: now, card: null }, ...s.words];
    s.days[day].reviewed = 14;
    s.log = [...(s.log || []), ...Array.from({ length: 14 }, (_, i) => ({ t: now, word: 'queue', type: 'meaning', rating: i < 12 ? 3 : 1, state: 2 }))];
    const items = [['presentPerfect', true], ['presentPerfect', true], ['presentPerfect', false], ['pastSimple', true], ['pastSimple', true]].map(([tense, right], i) => ({ tense, right, at: now, sentence: 'x' + i, verb: 'v', base: 'v', url: '', time: 0 }));
    await chrome.storage.local.set({ watch: s.watch, days: s.days, words: s.words, log: s.log, focus: { stats: {}, items } });
    localStorage.removeItem('card'); localStorage.removeItem('card-day');
  })()`);
  await app.run(`location.hash = '#history/today'`);
  await until('busy day', () => app.run(`!document.documentElement.classList.contains('dark') && document.querySelectorAll('.videos li').length >= 12`));
  await sleep(400);
  const openBusy = async () => {
    await app.run(`document.querySelector('.day .make').click()`);
    await until('card', () => app.run(`!!document.querySelector('.share canvas')?.dataset.ready`));
  };
  const card = () => app.run(`(() => { const c = document.querySelector('.share canvas'); return { h: c.height, ready: c.dataset.ready, sections: c.dataset.sections.split(','), shown: JSON.parse(c.dataset.shown), total: JSON.parse(c.dataset.total) }; })()`);
  const press2 = (selector) => app.run(`document.querySelector('${selector}').click()`);
  const keep = async (name, want) => {
    await until(name, () => app.run(`document.querySelector('.share canvas').dataset.ready.startsWith('${want}')`));
    await sleep(350);
    writeFileSync(join(shots, name), Buffer.from((await app.run(`document.querySelector('.share canvas').toDataURL('image/png')`)).split(',')[1], 'base64'));
  };
  await openBusy();
  await sleep(600);
  const busy = await card();
  ok('a busy day is all on the full card', busy.shown.watched === busy.total.watched && busy.total.watched >= 10 && busy.shown.words === busy.total.words && busy.total.words >= 10 && busy.sections.includes('tenses') && busy.sections.includes('reviews') && busy.h > 2500);
  await keep('k-full.png', 'full-sage-false-ar');
  await app.shot('k-dialog.png');
  for (const shape of ['post', 'story', 'square']) {
    await press2(`.share [data-value="${shape}"]`);
    await keep(`k-${shape}.png`, shape);
    const one = await card();
    ok(`a ${shape} card keeps its size and says what it left out`, one.h === ({ post: 1350, story: 1920, square: 1080 })[shape] && Object.entries(one.shown).every(([id, n]) => n <= one.total[id]));
  }
  await press2('.share [data-value="post"]');
  await until('post again', async () => (await card()).h === 1350);
  const crowded = (await card()).shown.watched;
  const toggle = (id) => press2(`.sections [data-section="${id}"] input.on`);
  const others = ['words', 'sentences', 'reviews', 'tenses', 'week'];
  for (const id of others) await toggle(id);
  await until('only the videos', async () => (await card()).sections.join() === 'day,watched');
  await keep('k-post-videos.png', 'post');
  ok('with sections left off, the others take their room', (await card()).shown.watched > crowded);
  for (const id of others) await toggle(id);
  await press2('.share [data-value="full"]');
  await press2('.share [data-value="en"]');
  await press2('.share [data-value="compact"]');
  await press2('.share [data-value="true"]');
  await keep('k-en-dark.png', 'full-sage-true-en-compact');
  await press2('.share [data-value="false"]');
  await press2('.share [data-value="comfy"]');
  await press2('.share [data-value="ar"]');
  await until('back to arabic', () => app.run(`document.querySelector('.share canvas').dataset.ready === 'full-sage-false-ar-comfy'`));
  const whole = (await card()).h;
  await press2('.sections [data-section="week"] input.on');
  await until('no week', async () => !(await card()).sections.includes('week'));
  ok('a section can be left off', (await card()).h < whole);
  await press2('.sections [data-section="day"] .down');
  await until('reordered', async () => (await card()).sections.slice(0, 2).join() === 'watched,day');
  ok('sections can be put in another order', true);
  await press2('.sections [data-section="words"] button.name');
  await app.run(`document.querySelector('.sections input[data-item="v:queue"]').click()`);
  await until('one word fewer', async () => (await card()).total.words === busy.total.words - 1);
  ok('one word can be left out of the card and stays saved', await app.run(`chrome.storage.local.get('words').then((d) => d.words.some((w) => w.word === 'queue'))`));
  const typed = (selector, text) => app.run(`(() => { const box = document.querySelector('${selector}'); box.value = '${text}'; box.dispatchEvent(new Event('input')); })()`);
  await typed('.card-name', 'يوم مخبز ومشي طويل');
  await typed('.card-note', 'النهارده فهمت امتى أقول have been');
  await until('note drawn', async () => (await card()).sections.includes('note'));
  await keep('k-mine.png', 'full');
  await app.shot('k-dialog-edited.png');
  await app.key('Escape', 'Escape');
  await until('closed again', () => app.run(`!document.querySelector('.share-back')`));
  await openBusy();
  const again2 = await card();
  ok('the choices and the note are remembered', again2.sections.slice(0, 2).join() === 'watched,day' && !again2.sections.includes('week') && again2.sections.includes('note') && again2.total.words === busy.total.words - 1 && await app.run(`document.querySelector('.card-name').value !== ''`));
  await app.size(420, 860);
  await sleep(500);
  await app.shot('k-narrow.png');
  await app.size(1320, 900);
  // ---- time spent away from YouTube, added by hand ----
  await app.front();
  await app.run(`location.hash = '#home'`);
  await until('today block', () => app.run(`!!document.querySelector('.today .add-time')`));
  const minutesToday = () => app.run(`chrome.storage.local.get('days').then((d) => Math.round((d.days['${TODAY}']?.watched || 0) / 60))`);
  const hadToday = await minutesToday();
  const openAdd = async (selector) => { await app.run(`document.querySelector('${selector}').click()`); await until('add dialog', () => app.run(`!!document.querySelector('.add form, .add .running')`)); };
  await openAdd('.today .add-time');
  ok('Add stays off until a length is chosen', await app.run(`document.querySelector('.add button[type=submit]').disabled`));
  await app.run(`document.querySelector('.add [data-kind="reading"]').click(); document.querySelector('.add [data-minutes="45"]').click(); document.querySelector('.add .what').value = 'The Hobbit';`);
  await app.shot('add-time.png');
  await app.run(`document.querySelector('.add button[type=submit]').click()`);
  await until('added', async () => (await minutesToday()) === hadToday + 45);
  ok('minutes added by hand join today', await app.run(`!document.querySelector('.add')`));
  await until('message', () => app.run(`!!document.querySelector('.toast.added .btn')`));
  await app.shot('home-added.png');
  await app.run(`location.hash = '#history/today'`);
  await until('in the history', () => app.run(`[...document.querySelectorAll('.videos .name')].some((n) => n.textContent === 'The Hobbit')`));
  ok('the history shows it with its kind and no link', await app.run(`!!document.querySelector('.videos .thumb.kind') && ![...document.querySelectorAll('.videos a.name')].some((a) => a.textContent === 'The Hobbit')`));
  ok('the day comes before the year', await app.run(`(() => { const top = (q) => document.querySelector(q).getBoundingClientRect().top; return top('.day') < top('.year'); })()`));
  ok('the goal can be an hour or two', await app.run(`!!document.querySelector('.goal [data-goal="60"]') && !!document.querySelector('.goal [data-goal="120"]')`));
  await app.shot('history-added.png');
  await app.run(`document.querySelector('.day .make').click()`);
  await until('card drawn', () => app.run(`!!document.querySelector('.share canvas')?.dataset.ready`));
  ok('and the day card has it', await app.run(`document.querySelector('.sections [data-section="watched"]').textContent.includes('The Hobbit')`));
  await app.shot('k-added.png');
  await app.key('Escape', 'Escape');
  await until('card closed', () => app.run(`!document.querySelector('.share-back')`));
  // taken back from the message
  await openAdd('.day .add-time');
  await app.run(`document.querySelector('.add [data-minutes="15"]').click(); document.querySelector('.add button[type=submit]').click()`);
  await until('fifteen more', async () => (await minutesToday()) === hadToday + 60);
  await until('undo offered', () => app.run(`!!document.querySelector('.toast.added .btn')`));
  await app.run(`document.querySelector('.toast.added .btn').click()`);
  await until('taken back', async () => (await minutesToday()) === hadToday + 45);
  ok('Undo takes them out again', true);
  // from an earlier day, that day is already chosen
  await app.run(`location.hash = '#history/${EARLIER}'`);
  await until('earlier day', () => app.run(`document.querySelector('.week .chip.on')?.dataset.day === '${EARLIER}'`));
  await openAdd('.day .add-time');
  ok('adding from an earlier day starts on that day', await app.run(`document.querySelector('.add [data-date="other"]').getAttribute('aria-pressed') === 'true' && document.querySelector('.add input[type=date]').value === '${EARLIER}'`));
  await sleep(400);
  ok('the date box sits under the three choices, and no choice is cut off', await app.run(`(() => { const seg = document.querySelector('.add .when .seg'); const box = document.querySelector('.add .when input[type=date]').getBoundingClientRect(); return box.top >= seg.getBoundingClientRect().bottom && box.width >= seg.getBoundingClientRect().width - 2 && [...seg.children].every((b) => b.scrollWidth <= b.clientWidth); })()`));
  await app.run(`document.querySelector('.add .when').scrollIntoView({ block: 'center' })`);
  await app.shot('add-date.png');
  await app.key('Escape', 'Escape');
  ok('Escape closes it', await app.run(`!document.querySelector('.add')`));

  // ---- a timer already added elsewhere is not added again ----
  await app.run(`chrome.storage.local.set({ timer: { startedAt: Date.now() - 5 * 60000 } })`);
  await sleep(500);
  await openAdd('.day .add-time');
  await app.run(`chrome.storage.local.set({ timer: null })`);
  await app.run(`document.querySelector('.add .running .btn.primary').click()`);
  await until('dialog catches up', () => app.run(`!!document.querySelector('.add form') && document.querySelector('.add input[type=number]').value === ''`));
  ok('a stale timer is not counted twice', (await minutesToday()) === hadToday + 45);
  await app.key('Escape', 'Escape');

  // ---- the timer ----
  await app.run(`location.hash = '#home'`);
  await until('home for the timer', () => app.run(`!!document.querySelector('.today .add-time')`));
  await openAdd('.today .add-time');
  await app.run(`document.querySelector('.add .row.end .btn.quiet').click()`);
  await until('running', () => app.run(`!!document.querySelector('.add .running .clock')`));
  await app.key('Escape', 'Escape');
  ok('a timer keeps going with the dialog closed, and Home says so', await until('timer on home', () => app.run(`/\\d/.test(document.querySelector('.today .add-time').textContent)`)));
  await app.run(`chrome.storage.local.set({ timer: { startedAt: Date.now() - 25 * 60000 } })`);
  await sleep(700);
  await openAdd('.today .add-time');
  await app.shot('timer.png');
  await app.run(`document.querySelector('.add .running .btn.primary').click()`);
  await until('stopped', () => app.run(`document.querySelector('.add input[type=number]')?.value === '25'`));
  ok('stopping fills in the time, to be checked first', true);
  await app.run(`document.querySelector('.add button[type=submit]').click()`);
  await until('timer added', async () => (await minutesToday()) === hadToday + 70);
  ok('and adds it, leaving no timer behind', await app.run(`chrome.storage.local.get('timer').then((d) => !d.timer)`));

  // the same, seen from the popup
  await popup.front();
  await popup.run(`location.reload()`);
  await until('popup button', () => popup.run(`!!document.querySelector('button.add-time')`));
  await popup.shot('popup.png');
  ok('the popup offers it too', true);

  await app.front();
  await app.run(`location.hash = '#settings'`);
  await until('version', () => app.run(`document.querySelector('#main').textContent.includes('${JSON.parse(readFileSync(join(ext, 'manifest.json'))).version}')`));
  ok('Settings says which version this is', true);
  await app.run(`window.scrollTo(0, document.body.scrollHeight)`);
  await sleep(300);
  await app.shot('settings-data.png');
  // how the new parts look in English and in the dark
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'en', appearance: 'dark' } })`);
  await app.run(`location.hash = '#home'`);
  await until('english home', () => app.run(`document.documentElement.lang === 'en' && !!document.querySelector('.today')`));
  await sleep(1200);
  await app.shot('home-en-dark.png');
  await openAdd('.today .add-time');
  ok('English: the dialog has no Arabic', await app.run(`!/[\\u0600-\\u06FF]/.test(document.querySelector('.add').textContent)`));
  await app.shot('add-time-en-dark.png');
  await app.size(380, 760);
  await sleep(400);
  await app.shot('add-time-narrow.png');
  await app.key('Escape', 'Escape');
  for (const hash of ['#home', '#history', '#words', '#settings']) {
    await app.run(`location.hash = '${hash}'`);
    await sleep(700);
    const [wide, room] = await app.run(`[document.documentElement.scrollWidth, document.documentElement.clientWidth]`);
    if (wide > room) console.log('too wide at', hash, wide, room, await app.run(`[...document.querySelectorAll('body *')].filter((n) => n.getBoundingClientRect().right > ${room} + 1 || n.getBoundingClientRect().left < -1).slice(0, 6).map((n) => n.tagName + '.' + n.className + ' ' + Math.round(n.getBoundingClientRect().width)).join(' | ')`));
    ok(`${hash.slice(1)} fits a narrow window`, wide <= room);
    await app.shot(`narrow-${hash.slice(1)}.png`);
  }
  await app.run(`location.hash = '#home'`);
  await app.size(1320, 900);
  await app.key('Escape', 'Escape');
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { help: 'ar', appearance: 'auto' } })`);
  await sleep(600);

  // time on an English video counts even when its captions never arrive; a video with no English does not
  const secondsOn = (id) => app.run(`chrome.storage.local.get('watch').then((d) => d.watch?.['${TODAY}']?.['${id}']?.seconds || 0)`);
  for (const id of ['nocaptions', 'arabic', 'recitation', 'dubbed']) {
    const other = await open(origin + '/watch?v=' + id);
    await other.front();
    await until('player ' + id, () => other.run(`!!document.querySelector('video').duration`));
    await other.run(`document.querySelector('video').play()`);
    // the Arabic video shows its own captions on screen, as YouTube does
    if (id === 'arabic') await other.run(`document.querySelector('#movie_player').insertAdjacentHTML('beforeend', '<div class="ytp-caption-window-container"><div class="caption-window"><span class="caption-visual-line">في التعلم الذاتي من خمس سنين هقول لك ملخص</span></div></div>')`);
    await sleep(14000);
    if (id === 'arabic') ok('Arabic captions on the screen are not taken for English lines', await other.run(`!/[\\u0600-\\u06FF]/.test(document.querySelector('#wordtrail-overlay')?.shadowRoot.querySelector('.en')?.textContent || '')`));
    await other.run(`document.querySelector('video').pause()`);
  }
  const counted = await secondsOn('nocaptions');
  console.log('counted without captions:', counted);
  ok('an English video counts its time even when the captions never arrive', counted >= 10);
  ok('a video with no English captions is not counted', await secondsOn('arabic') === 0);
  ok('nor is an Arabic-named one that only carries English subtitles', await secondsOn('recitation') === 0);
  ok('nor an Arabic one that YouTube has dubbed into English', await secondsOn('dubbed') === 0);
  // two words saved one right after the other both get the sound
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { mode: 'watch', focus: '' } })`);
  await page.front();
  await video('v.playbackRate = 1; v.currentTime = 13.2; await v.play();');
  await until('the fourth sentence', () => page.run(`Boolean(${word('patience')})`));
  const saveNow = async (w) => {
    await page.run(`${word(w)}.click()`);
    await until('card for ' + w, () => page.run(`!${O}.querySelector('.card').hidden && !${O}.querySelector('.card .actions .btn.primary').disabled`));
    await page.run(`${O}.querySelector('.card .actions .btn.primary').click()`);
    await until(w + ' saved', () => page.run(`${O}.querySelector('.card .actions .btn.primary').disabled`));
  };
  await saveNow('secret');
  await until('recording', () => page.run(`!${O}.querySelector('.taping').hidden`));
  await saveNow('patience');
  await until('both have sound', () => app.run(`chrome.storage.local.get(['audio:secret', 'audio:patience']).then((d) => Boolean(d['audio:secret'] && d['audio:patience']))`));
  ok('a second word saved while the first is being recorded does not cut it off', true);
  await page.key('Escape', 'Escape');
  await app.front();
  await app.run(`location.hash = '#home'`);
  await sleep(600);
  const quiet = errors.length;
  await app.run(`(() => { window.realDay = Object.getOwnPropertyDescriptor(Intl.DateTimeFormat.prototype, 'format'); Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', { configurable: true, get() { throw new Error('broken on purpose'); } }); location.hash = '#history'; })()`);
  await until('the failure is said', () => app.run(`!!document.querySelector('#main .error')`));
  await app.run(`Object.defineProperty(Intl.DateTimeFormat.prototype, 'format', window.realDay); document.querySelector('#main .btn').click()`);
  await until('the page after another try', () => app.run(`!document.querySelector('#main .error') && !!document.querySelector('#main .panel, #main section')`));
  ok('a page that fails says so and offers another try', true);
  await sleep(300);
  errors.splice(quiet);
  // listen first: the line waits behind a blur, here and in the column, until it is pointed at
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { listenFirst: true, translation: 'always', panel: true, mode: 'watch', enabled: true } })`);
  await page.front();
  await video('v.playbackRate = 1; v.currentTime = 5; await v.play();');
  await page.run(`${P}.querySelector('[role=tab]').click()`);
  await until('the line held back', () => page.run(`!!${O}.querySelector('.en.peek') && ${P}.querySelectorAll('.lines .en.blind').length > 1`));
  await sleep(400);
  ok('listen first blurs the line, and its Arabic even when set to always', await page.run(`getComputedStyle(${O}.querySelector('.en')).filter.includes('blur') && ${O}.querySelector('.tr').classList.contains('peek')`));
  ok('and the column beside it', await page.run(`getComputedStyle(${P}.querySelector('.lines .en.blind')).filter.includes('blur')`));
  await page.shot('listen-first.png');
  const at = await page.run(`(() => { const r = ${O}.querySelector('.en').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; })()`);
  await page.hover([at[0] - 8, at[1]]);
  await page.hover(at);
  await sleep(500);
  ok('pointing at it shows it', await page.run(`getComputedStyle(${O}.querySelector('.en')).filter === 'none'`));
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { listenFirst: false, translation: 'hover' } })`);
  await until('the line back', () => page.run(`!${O}.querySelector('.en.peek')`));
  await video('v.pause();');

  // typing an answer in review, and changing the card
  await app.front();
  const shelved = await app.run(`chrome.storage.local.get(['words', 'log'])`);
  await app.run(`(async () => {
    const seen = { state: 2, due: Date.now() + 9 * 86400000, stability: 9, difficulty: 5, scheduled_days: 9, elapsed_days: 0, reps: 1, lapses: 0, learning_steps: 0, last_review: Date.now() };
    const unseen = { state: 0, due: Date.now(), stability: 0, difficulty: 0, scheduled_days: 0, elapsed_days: 0, reps: 0, lapses: 0, learning_steps: 0, last_review: null };
    await chrome.storage.local.set({ log: [], words: [{ word: 'bread', sentence: 'We bake fresh bread here.', translation: '', url: '', time: 0, created: Date.now(), card: { meaning: 'عيش' }, cards: { meaning: seen, cloze: unseen, listening: seen } }] });
    location.hash = '#home';
    setTimeout(() => { location.hash = '#review'; }, 200);
  })()`);
  await until('a card to type into', () => app.run(`!!document.querySelector('.flashcard input.answer')`));
  const type = (text) => app.run(`(() => { const i = document.querySelector('input.answer'); i.focus(); i.value = ${JSON.stringify(text)}; i.dispatchEvent(new Event('input')); })()`);
  await type('brad');
  await app.shot('answer-typing.png');
  await app.key('Enter', 'Enter');
  await until('what was wrong', () => app.run(`!!document.querySelector('.verdict.wrong') && document.querySelectorAll('.rate').length === 4`));
  ok('a wrong answer shows the missed letter and points at Again', await app.run(`[...document.querySelectorAll('.verdict .should .miss')].map((n) => n.textContent).join('') === 'e' && document.querySelector('.rate.suggested').classList.contains('r1')`));
  await sleep(800);
  await app.shot('answer-wrong.png');
  await app.run(`document.querySelector('.card-tools button').click()`);
  await until('the editor', () => app.run(`!!document.querySelector('.flashcard .edit-word')`));
  await app.shot('card-editing.png');
  await app.run(`(() => { const f = document.querySelector('.edit-word'); const set = (n, v) => { n.value = v; n.dispatchEvent(new Event('input')); }; const [meaning, memo] = f.querySelectorAll('textarea'); set(meaning, 'خبز'); set(memo, 'من المخبز'); f.requestSubmit(); })()`);
  await until('the card changed', () => app.run(`document.querySelector('.flashcard .memo')?.textContent === 'من المخبز' && document.querySelector('.flashcard .meaning').textContent === 'خبز'`));
  ok('the meaning and a note can be changed on the card', await app.run(`chrome.storage.local.get('words').then((d) => d.words[0].memo === 'من المخبز' && d.words[0].card.meaning === 'خبز')`));
  await sleep(600);
  await app.key('Space', ' ');
  await until('graded', () => app.run(`chrome.storage.local.get('log').then((d) => d.log.length === 1 && d.log[0].rating === 1)`));
  ok('and Space then grades it Again', true);
  await until('the card again', () => app.run(`!!document.querySelector('.flashcard input.answer')`));
  await type('Bread');
  await app.key('Enter', 'Enter');
  await until('right', () => app.run(`!!document.querySelector('.verdict.right') && document.querySelectorAll('.rate').length === 4`));
  ok('a right answer says so and points at Good', await app.run(`document.querySelector('.rate.suggested').classList.contains('r3')`));
  await app.shot('review-card.png');
  // asking the AI opens a page beside the card
  await app.run(`document.querySelector('.ai-open').click()`);
  await until('the AI page', () => app.run(`!!document.querySelector('.ai-side')`));
  await sleep(900);
  ok('asking opens a page to the right of the card, about its sentence', await app.run(`(() => { const c = document.querySelector('.fcard').getBoundingClientRect(); const a = document.querySelector('.ai-side').getBoundingClientRect(); return a.left >= c.right && a.right <= innerWidth && !document.querySelector('.fcard .ai') && document.querySelector('.ai-about').textContent.includes('fresh bread'); })()`));
  await app.run(`[...document.querySelectorAll('.ai-side .ai-chip')].find((b) => b.textContent === 'أمثلة تانية').click()`);
  await until('an answer', () => app.run(`!!document.querySelector('.ai-side .ai-text')`));
  await app.run(`(() => { const f = document.querySelector('.ai-side .ai-ask'); const i = f.querySelector('input'); i.value = 'why?'; i.dispatchEvent(new Event('input')); f.requestSubmit(); })()`);
  await until('a second answer', () => app.run(`document.querySelectorAll('.ai-side .ai-text').length === 2`));
  ok('each answer stays under its question', await app.run(`[...document.querySelectorAll('.ai-side .ai-q')].map((q) => q.textContent).join('|') === 'أمثلة تانية|why?'`));
  await sleep(400);
  await app.shot('ai-page.png');
  await app.key('Escape', 'Escape');
  await app.key('Escape', 'Escape');
  await until('the page gone', () => app.run(`!document.querySelector('.ai-side')`));
  await sleep(700);
  ok('Escape puts the page away and the card goes back to the middle', await app.run(`(() => { const m = document.querySelector('#main').getBoundingClientRect(); const c = document.querySelector('.fcard').getBoundingClientRect(); return Math.abs((m.left + m.right) / 2 - (c.left + c.right) / 2) < 3 && !!document.querySelector('.fcard .ai-open') && document.querySelectorAll('.rate').length === 4; })()`));
  await app.run(`window.confirm = () => true; document.querySelectorAll('.card-tools button')[1].click()`);
  await until('deleted', () => app.run(`chrome.storage.local.get('words').then((d) => d.words.length === 0)`));
  ok('a card can be deleted from the review', true);
  await app.run(`chrome.storage.local.set(${JSON.stringify(shelved)})`);
  await app.run(`location.hash = '#words'`);
  await until('the words again', () => app.run(`!!document.querySelector('.wordlist li .wl-open')`));
  await sleep(700);
  await app.shot('mywords-tiles.png');
  await app.run(`document.querySelector('.wordlist li .wl-open').click()`);
  await app.run(`[...document.querySelectorAll('.wl-side .row button')].find((b) => b.textContent === 'عدّل').click()`);
  ok('a word can be edited beside the list too', await app.run(`document.querySelectorAll('.wl-side .edit-word textarea').length === 2 && !document.querySelector('.wl-side .dict-senses')`));
  await app.shot('word-editing.png');
  await app.run(`document.querySelector('.edit-word textarea').focus()`);
  await app.key('Escape', 'Escape');
  ok('Escape gives the edit up and keeps the word open', await app.run(`!document.querySelector('.edit-word') && !!document.querySelector('.wl-side.open')`));

  // ---- the "discover" list and the tour of the pages ----
  const T = `document.querySelector('#wordtrail-tour')?.shadowRoot`;
  const lit = (tab, node) => tab.run(`(() => { const r = ${T}.querySelector('.ring').getBoundingClientRect(); const n = ${node}.getBoundingClientRect(); return r.left <= n.left && r.top <= n.top && r.right >= n.right && r.bottom >= n.bottom; })()`);
  const inView = (tab) => tab.run(`(() => { const r = ${T}.querySelector('.step').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; })()`);
  await app.front();
  await app.run(`location.hash = '#home'`);
  await until('discover', () => app.run(`Boolean(document.querySelector('.discover li'))`));
  // (the run so far has tried nearly everything: forget some, to see the list as a newer learner would)
  await app.run(`chrome.storage.local.set({ found: { tourApp: 1, tourVideo: 1, word: 1 } })`);
  await until('three offered', () => app.run(`document.querySelectorAll('.discover li').length === 3`));
  ok('home offers three things not tried yet', await app.run(`!document.querySelector('.discover li.done')`));
  await app.run(`document.querySelector('.discover').scrollIntoView({ block: 'center' })`);
  await app.shot('discover.png');
  await app.run(`document.querySelector('.discover .dc-all').click()`);
  await until('the whole list', () => app.run(`document.querySelectorAll('.discover li').length === 12`));
  ok('all twelve can be seen, with what was tried ticked', await app.run(`document.querySelectorAll('.discover li.done').length >= 2 && ['word', 'save'].every((n) => document.querySelector('.discover li[data-find="' + n + '"]').classList.contains('done'))`));
  await app.run(`window.scrollTo(0, 0); document.querySelector('.discover .dc-tour').click()`);
  await until('the tour', () => app.run(`Boolean(${T}?.querySelector('.step'))`));
  await app.run(`${T}.querySelector('.next').click()`);
  await sleep(700);
  ok('the tour lights the part of the menu it speaks of', await lit(app, `document.querySelector('nav a.go.home')`) && await inView(app));
  await app.shot('tour-app.png');
  let stops = 2;
  while (await app.run(`${T}.querySelector('.skip').hidden === false`)) { await app.run(`${T}.querySelector('.next').click()`); await sleep(450); stops++; ok(`tour step ${stops} is on the screen`, await inView(app)); }
  ok('ten stops, ending with the video', stops === 10 && await app.run(`${T}.querySelector('.extra a')?.href.includes('youtube.com')`));
  await app.run(`${T}.querySelector('.next').click()`);
  ok('Done closes it', await app.run(`!document.querySelector('#wordtrail-tour')`));
  await app.run(`chrome.runtime.sendMessage({ type: 'found', key: 'tourApp', on: false })`);
  await app.run(`location.hash = '#welcome'`);
  await until('tour by itself', () => app.run(`Boolean(${T}?.querySelector('.step'))`));
  await app.key('Escape', 'Escape');
  ok('a new learner gets it by itself on the welcome page, and Escape skips it', await app.run(`!document.querySelector('#wordtrail-tour')`));
  await until('remembered', () => app.run(`chrome.storage.local.get('found').then((d) => Boolean(d.found.tourApp))`));

  // ---- Arabic videos counted before ----
  await app.run(`chrome.storage.local.get(['watch', 'days']).then(({ watch = {}, days = {} }) => { (watch['${TODAY}'] ||= {}).oldarabic = { seconds: 300, first: 1, last: 2, at: 0, title: 'القصة الكاملة', channel: 'عبداللطيف' }; (days['${TODAY}'] ||= {}).watched = (days['${TODAY}'].watched || 0) + 300; return chrome.storage.local.set({ watch, days }); })`);
  const secondsHeld = () => app.run(`chrome.storage.local.get('days').then((d) => d.days['${TODAY}'].watched)`);
  const arabicSeconds = await secondsHeld();
  await app.front();
  await app.run(`location.hash = '#history'`);
  await until('the old Arabic video', () => app.run(`Boolean(document.querySelector('.arabic-left .btn'))`));
  await sleep(500);
  await app.shot('arabic-left.png');
  await app.run(`window.confirm = (text) => { window.asked = text; return false; }; document.querySelector('.arabic-left .btn').click()`);
  ok('it names what it would remove, and removes nothing when told no', await app.run(`window.asked.includes('القصة الكاملة')`) && await secondsHeld() === arabicSeconds);
  // (what is Arabic-named today: this one, and any the run left there)
  const arabicToday = await app.run(`chrome.storage.local.get('watch').then((d) => Object.values(d.watch['${TODAY}']).filter((v) => !v.manual && !v.from && !v.media && /\\p{Script=Arabic}/u.test(v.title + ' ' + v.channel)).reduce((sum, v) => sum + v.seconds, 0))`);
  await app.run(`window.confirm = () => true; document.querySelector('.arabic-left .btn').click()`);
  await until('removed', () => app.run(`!document.querySelector('.arabic-left')`));
  ok('told yes, they leave the history and their minutes with them', arabicToday >= 300 && await secondsHeld() === arabicSeconds - arabicToday && await app.run(`chrome.storage.local.get('watch').then((d) => !d.watch['${TODAY}']?.oldarabic)`));

  // ---- the tour on the video ----
  await app.run(`chrome.runtime.sendMessage({ type: 'found', key: 'tourVideo', on: false })`);
  await app.run(`chrome.runtime.sendMessage({ type: 'setPrefs', patch: { mode: 'watch', focus: '', enabled: true } })`);
  const visit = await open(origin + '/watch?v=abc');
  await visit.front();
  await until('player', () => visit.run(`!!document.querySelector('video').duration`));
  await visit.run(`document.querySelector('video').currentTime = 9.5; document.querySelector('video').play()`);
  await until('the offer', () => visit.run(`Boolean(${O}?.querySelector('.offer')) && !${O}.querySelector('.offer').hidden`));
  ok('a first video offers the tour without stopping', await visit.run(`!document.querySelector('video').paused`));
  await sleep(400);
  ok('the offer fits its box', await visit.run(`(() => { const o = ${O}.querySelector('.offer'); const box = o.getBoundingClientRect(); return o.scrollWidth <= o.clientWidth && [...o.querySelectorAll('button')].every((b) => { const r = b.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right; }); })()`));
  await visit.shot('tour-offer.png');
  await visit.run(`${O}.querySelector('.offer .btn.primary').click()`);
  await until('tour on the video', () => visit.run(`Boolean(${T}?.querySelector('.step'))`));
  await sleep(700);
  ok('it holds the video and lights the sentence', await visit.run(`document.querySelector('video').paused`) && await lit(visit, `${O}.querySelector('.en')`) && await inView(visit));
  await visit.shot('tour-words.png');
  await visit.run(`${T}.querySelector('.next').click()`);
  await sleep(700);
  ok('then the tools, brought out to be seen', await lit(visit, `${O}.querySelector('.tools')`) && await visit.run(`getComputedStyle(${O}.querySelector('.tools')).opacity === '1'`));
  await visit.shot('tour-tools.png');
  let seen = 2;
  while (await visit.run(`${T}.querySelector('.skip').hidden === false`)) { await visit.run(`${T}.querySelector('.next').click()`); await sleep(500); seen++; ok(`video tour step ${seen} is on the screen`, await inView(visit)); await visit.shot(`tour-video-${seen}.png`); }
  ok('the video tour goes through the button, the transcript and the keys', seen >= 5);
  await visit.run(`${T}.querySelector('.next').click()`);
  ok('and gives the video back', await until('going', () => visit.run(`!document.querySelector('#wordtrail-tour') && !document.querySelector('video').paused`)));
  await visit.run(`document.querySelector('video').pause()`);
  await visit.run(`${B}.querySelector('.wt').click()`);
  await visit.run(`[...${O}.querySelectorAll('.menu .row')].find((b) => b.textContent === 'جولة تعريفية').click()`);
  await until('tour again', () => visit.run(`Boolean(${T}?.querySelector('.step'))`));
  await visit.key('KeyB', 'b');
  await visit.key('Escape', 'Escape');
  ok('it can be taken again from the button; the keys are its own until Escape', await visit.run(`!document.querySelector('#wordtrail-tour') && ${O}.querySelector('.jot:not(.offer)').hidden`));
  console.log('script errors and warnings:', errors.length ? errors : 'none');
} catch (e) {
  console.log('FAILED:', e.message);
  console.log('errors:', errors);
  console.log('caption requests:', requests);
  process.exitCode = 1;
} finally {
  if (socket?.readyState === 1) await cdp('Browser.close').catch(() => {});
  await sleep(1000);
  browser.kill(); server.close(); socket?.close();
  // The copy of the extension and the browser profile: tens of megabytes a run, which add up.
  await sleep(1500);
  try { rmSync(work, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) { console.log('left behind:', work, e.code); }
}
