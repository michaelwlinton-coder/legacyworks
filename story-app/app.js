/* Legacy Works story app: test prototype.
   Data lives in a test Supabase project. Every request goes through
   database functions that check the person's private link code. */
'use strict';
const SB = 'https://whgnxqgtiephogeogksa.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndoZ254cWd0aWVwaG9nZW9na3NhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5ODI3NDgsImV4cCI6MjExMzU1ODc0OH0.d3pEAD6bELKN-JQRpPzxtLacWE1DIFeYaHHmr1Qp39M';
const PART_BYTES = 6 * 1024 * 1024;

/* ---------- small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const app = () => $('#app');
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
/* Files are private. The media function hands out short-lived links, checked against the person's link code. */
const SIGNED = {};
const pub = p => SIGNED[p] || '';
async function mediaFn(body) {
  const r = await fetch(`${SB}/functions/v1/media`, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(body)});
  const t = await r.text(); let j = {}; try { j = JSON.parse(t); } catch (e) {}
  if (!r.ok) throw new Error(j.error || ('Files ' + r.status));
  return j;
}
function mediaPaths(obj, famId, out = new Set()) {
  if (typeof obj === 'string') { if ((famId && obj.startsWith(famId + '/')) || obj.startsWith('bunny:')) out.add(obj); }
  else if (Array.isArray(obj)) obj.forEach(x => mediaPaths(x, famId, out));
  else if (obj && typeof obj === 'object') Object.values(obj).forEach(x => mediaPaths(x, famId, out));
  return out;
}
async function signAll(token, data, famId) {
  const paths = [...mediaPaths(data, famId)].filter(p => !SIGNED[p]);
  for (let i = 0; i < paths.length; i += 250) {
    const j = await mediaFn({token, action: 'read', paths: paths.slice(i, i + 250)});
    Object.assign(SIGNED, j.urls || {});
  }
}
const baseMime = m => String(m || '').split(';')[0] || 'video/mp4';
const ext = m => baseMime(m).includes('webm') ? 'webm' : baseMime(m).includes('mp4') ? 'mp4' : 'bin';
const fmtDate = d => new Date(d).toLocaleDateString(undefined, {month: 'short', day: 'numeric'});
const fmtTime = s => { s = Math.max(0, Math.round(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => t.hidden = true, ms); }
function linkFor(token, kind) { return location.origin + location.pathname + '#/' + (kind || 'h') + '/' + token; }

async function rpc(fn, args) {
  const r = await fetch(`${SB}/rest/v1/rpc/${fn}`, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json'}, body: JSON.stringify(args || {})});
  const t = await r.text();
  if (!r.ok) { let m = t; try { m = JSON.parse(t).message || t; } catch (e) {} throw new Error(m); }
  return t ? JSON.parse(t) : null;
}
async function putOnce(path, blob, type) {
  const sig = await mediaFn({token: S.token, action: 'upload', path});
  if (sig.exists) return; // already saved on an earlier try
  const r = await fetch(sig.url, {method: 'PUT', headers: {'Content-Type': type || blob.type || 'application/octet-stream', 'cache-control': 'max-age=31536000'}, body: blob});
  if (r.ok) return;
  const t = await r.text();
  if (r.status === 409 || /exists|Duplicate/i.test(t)) return; // already saved on an earlier try
  throw new Error('Upload ' + r.status + ' ' + t.slice(0, 120));
}

/* Upload queue: one piece at a time, keeps retrying until it gets through. */
class Uploader {
  constructor(onChange) { this.q = []; this.busy = false; this.done = 0; this.total = 0; this.fails = 0; this.waiters = []; this.onChange = onChange || (() => {}); }
  add(path, blob, type) { this.q.push({path, blob, type}); this.total += blob.size; this.onChange(); this.run(); }
  async run() {
    if (this.busy) return; this.busy = true;
    while (this.q.length) {
      const it = this.q[0];
      try { await putOnce(it.path, it.blob, it.type); this.q.shift(); this.done += it.blob.size; this.fails = 0; this.onChange(); }
      catch (e) { this.fails++; this.onChange(e); await sleep(Math.min(15000, 800 * 2 ** this.fails)); }
    }
    this.busy = false; const w = this.waiters; this.waiters = []; w.forEach(f => f());
  }
  idle() { return (this.q.length || this.busy) ? new Promise(r => this.waiters.push(r)) : Promise.resolve(); }
  get pct() { return this.total ? Math.round(100 * this.done / this.total) : 0; }
}

/* Recorder: records in one-second pieces and sends every ~6 MB to the cloud while still recording. */
function pickMime() {
  const opts = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
  for (const m of opts) { try { if (window.MediaRecorder && MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
  return '';
}
function pickAudioMime() {
  for (const m of ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']) { try { if (MediaRecorder.isTypeSupported(m)) return m; } catch (e) {} }
  return '';
}
class StoryRecorder {
  constructor(prefix, uploader, mime) { this.prefix = prefix; this.up = uploader; this.mime = mime; this.buf = []; this.size = 0; this.n = 0; this.parts = []; }
  start(stream, opts = {}) {
    const o = {mimeType: this.mime, audioBitsPerSecond: 128000};
    if (!opts.audioOnly) o.videoBitsPerSecond = 4000000;
    try { this.mr = new MediaRecorder(stream, o); } catch (e) { this.mr = new MediaRecorder(stream); this.mime = this.mr.mimeType; }
    this.mr.ondataavailable = e => { if (e.data && e.data.size) { this.buf.push(e.data); this.size += e.data.size; if (this.size >= PART_BYTES) this.flush(); } };
    this.mr.start(1000); this.t0 = performance.now();
  }
  get seconds() { return this.t0 ? (performance.now() - this.t0) / 1000 : 0; }
  flush() {
    if (!this.buf.length) return;
    const type = baseMime(this.mime || this.mr.mimeType);
    const blob = new Blob(this.buf, {type}); this.buf = []; this.size = 0;
    const path = `${this.prefix}/part-${String(this.n++).padStart(4, '0')}.${ext(type)}`;
    this.parts.push(path); this.up.add(path, blob, type);
  }
  stop() { return new Promise(res => { if (!this.mr || this.mr.state === 'inactive') return res(); this.mr.onstop = () => { this.flush(); res(); }; try { this.mr.requestData(); } catch (e) {} this.mr.stop(); }); }
}
async function getCamera(audioOnly) {
  const audio = {echoCancellation: false, noiseSuppression: true, autoGainControl: true};
  if (audioOnly) return navigator.mediaDevices.getUserMedia({audio});
  try { return await navigator.mediaDevices.getUserMedia({audio, video: {facingMode: 'user', width: {ideal: 1920}, height: {ideal: 1080}, frameRate: {ideal: 30}}}); }
  catch (e) { if (e && e.name === 'NotAllowedError') throw e; return navigator.mediaDevices.getUserMedia({audio: true, video: true}); }
}
function stopStream(s) { try { s && s.getTracks().forEach(t => t.stop()); } catch (e) {} }
let wakeLock = null;
async function keepAwake(on) { try { if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen'); else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; } } catch (e) {} }
function frameToJpeg(video, maxW = 960) {
  return new Promise(res => {
    try {
      const w = video.videoWidth, h = video.videoHeight; if (!w) return res(null);
      const sc = Math.min(1, maxW / w), c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      c.getContext('2d').drawImage(video, 0, 0, c.width, c.height); c.toBlob(b => res(b), 'image/jpeg', .85);
    } catch (e) { res(null); }
  });
}
function cameraError(e) {
  if (e && e.name === 'NotAllowedError') return 'The camera or microphone is blocked for this page. In your browser settings, allow the camera and microphone for this site, then try again.';
  if (!window.MediaRecorder) return 'This browser cannot record here. Try "Use my camera app instead" below.';
  return 'We could not open the camera (' + (e && (e.message || e.name)) + ').';
}
let leaveGuard = false;
window.addEventListener('beforeunload', e => { if (leaveGuard) { e.preventDefault(); e.returnValue = ''; } });

/* ---------- scanner: find the edges, straighten, clean up ---------- */
function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }
let cvReady = null;
function loadCV() {
  if (cvReady) return cvReady;
  cvReady = (async () => {
    await loadScript('https://docs.opencv.org/4.7.0/opencv.js');
    if (window.cv instanceof Promise) window.cv = await window.cv;
    for (let i = 0; i < 100 && !(window.cv && window.cv.Mat); i++) await sleep(100);
    await loadScript('https://cdn.jsdelivr.net/gh/ColonelParrot/jscanify@master/src/jscanify.min.js');
    if (!(window.cv && window.cv.Mat && window.jscanify)) throw new Error('scanner not ready');
    return true;
  })();
  return cvReady;
}
async function autoCorners(canvas) {
  await Promise.race([loadCV(), sleep(15000).then(() => { throw new Error('timeout'); })]);
  const sc = Math.min(1, 900 / Math.max(canvas.width, canvas.height));
  const small = document.createElement('canvas'); small.width = Math.round(canvas.width * sc); small.height = Math.round(canvas.height * sc);
  small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
  const scanner = new window.jscanify(); const mat = window.cv.imread(small);
  try {
    const contour = scanner.findPaperContour(mat); if (!contour) return null;
    const c = scanner.getCornerPoints(contour);
    const pts = [c.topLeftCorner, c.topRightCorner, c.bottomRightCorner, c.bottomLeftCorner];
    if (pts.some(p => !p)) return null;
    const out = pts.map(p => ({x: p.x / sc, y: p.y / sc}));
    const area = Math.abs(out.reduce((a, p, i) => { const q = out[(i + 1) % 4]; return a + p.x * q.y - q.x * p.y; }, 0) / 2);
    if (area < canvas.width * canvas.height * 0.12) return null; // too small to be the photo
    return out;
  } finally { mat.delete(); }
}
function solveHomography(dst, src) { // maps dst (u,v) -> src (x,y)
  const A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = dst[i], {x, y} = src[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  }
  for (let c = 0; c < 8; c++) {
    let p = c; for (let r = c + 1; r < 8; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]]; [b[c], b[p]] = [b[p], b[c]];
    for (let r = 0; r < 8; r++) if (r !== c) { const f = A[r][c] / A[c][c]; for (let k = c; k < 8; k++) A[r][k] -= f * A[c][k]; b[r] -= f * b[c]; }
  }
  return b.map((v, i) => v / A[i][i]);
}
function warpAndClean(srcCanvas, q) {
  const d = (a, c) => Math.hypot(a.x - c.x, a.y - c.y);
  let W = Math.max(d(q[0], q[1]), d(q[3], q[2])), H = Math.max(d(q[0], q[3]), d(q[1], q[2]));
  const sc = Math.min(1, 2400 / Math.max(W, H)); W = Math.round(W * sc); H = Math.round(H * sc);
  const h = solveHomography([[0, 0], [W, 0], [W, H], [0, H]], q);
  const sw = srcCanvas.width, sh = srcCanvas.height, src = srcCanvas.getContext('2d').getImageData(0, 0, sw, sh).data;
  const out = document.createElement('canvas'); out.width = W; out.height = H;
  const ctx = out.getContext('2d'), img = ctx.createImageData(W, H), o = img.data;
  for (let v = 0; v < H; v++) for (let u = 0; u < W; u++) {
    const den = h[6] * u + h[7] * v + 1, x = (h[0] * u + h[1] * v + h[2]) / den, y = (h[3] * u + h[4] * v + h[5]) / den;
    const x0 = Math.max(0, Math.min(sw - 2, Math.floor(x))), y0 = Math.max(0, Math.min(sh - 2, Math.floor(y))), fx = Math.min(1, Math.max(0, x - x0)), fy = Math.min(1, Math.max(0, y - y0));
    const i00 = (y0 * sw + x0) * 4, i10 = i00 + 4, i01 = i00 + sw * 4, i11 = i01 + 4, oi = (v * W + u) * 4;
    for (let k = 0; k < 3; k++) o[oi + k] = (src[i00 + k] * (1 - fx) + src[i10 + k] * fx) * (1 - fy) + (src[i01 + k] * (1 - fx) + src[i11 + k] * fx) * fy;
    o[oi + 3] = 255;
  }
  // gentle clean-up: stretch each color so faded or yellowed prints get their contrast back
  for (let k = 0; k < 3; k++) {
    const hist = new Uint32Array(256); for (let i = k; i < o.length; i += 4) hist[o[i]]++;
    const n = W * H; let lo = 0, hi = 255, acc = 0;
    for (; lo < 255; lo++) { acc += hist[lo]; if (acc > n * 0.004) break; }
    acc = 0; for (; hi > 0; hi--) { acc += hist[hi]; if (acc > n * 0.004) break; }
    if (hi - lo < 40) continue;
    const s = Math.min(1.8, 255 / (hi - lo)); for (let i = k; i < o.length; i += 4) o[i] = Math.max(0, Math.min(255, (o[i] - lo) * s));
  }
  ctx.putImageData(img, 0, 0); return out;
}
async function scanEditor(box, file) {
  box.innerHTML = `<h2>Line up the corners</h2><p class="muted small" id="smsg">Finding the edges of your photo...</p><div class="scanwrap" id="sw"><canvas id="sc"></canvas><svg id="sv"><polygon id="poly" fill="rgba(181,83,47,.15)" stroke="#b5532f" stroke-width="3"/></svg></div>
    <div class="row" style="margin-top:12px"><button class="btn grow" id="sok">Straighten and clean up</button><button class="btn ghost" id="sx">Cancel</button></div>`;
  const img = await loadImage(URL.createObjectURL(file));
  const sc0 = Math.min(1, 2400 / Math.max(img.naturalWidth, img.naturalHeight));
  const work = document.createElement('canvas'); work.width = Math.round(img.naturalWidth * sc0); work.height = Math.round(img.naturalHeight * sc0);
  work.getContext('2d').drawImage(img, 0, 0, work.width, work.height);
  const view = $('#sc', box); view.width = work.width; view.height = work.height; view.getContext('2d').drawImage(work, 0, 0);
  const wrap = $('#sw', box); wrap.style.maxWidth = Math.min(720, Math.round(window.innerHeight * 0.6 * work.width / work.height)) + 'px';
  const ix = work.width * 0.08, iy = work.height * 0.08;
  let q = [{x: ix, y: iy}, {x: work.width - ix, y: iy}, {x: work.width - ix, y: work.height - iy}, {x: ix, y: work.height - iy}];
  const handles = q.map(() => { const h = document.createElement('div'); h.className = 'handle'; wrap.appendChild(h); return h; });
  $('#sv', box).setAttribute('viewBox', `0 0 ${work.width} ${work.height}`);
  const draw = () => { const k = wrap.clientWidth / work.width; q.forEach((p, i) => { handles[i].style.left = p.x * k + 'px'; handles[i].style.top = p.y * k + 'px'; }); $('#poly', box).setAttribute('points', q.map(p => p.x + ',' + p.y).join(' ')); };
  draw(); window.addEventListener('resize', draw);
  handles.forEach((h, i) => {
    h.onpointerdown = e => {
      h.setPointerCapture(e.pointerId);
      h.onpointermove = ev => { const r = wrap.getBoundingClientRect(), k = work.width / r.width; q[i] = {x: Math.max(0, Math.min(work.width, (ev.clientX - r.left) * k)), y: Math.max(0, Math.min(work.height, (ev.clientY - r.top) * k))}; draw(); };
      h.onpointerup = () => { h.onpointermove = null; };
    };
  });
  autoCorners(work).then(c => { if (c) { q = c; draw(); $('#smsg', box).textContent = 'Found it! Drag a corner if it needs a nudge.'; } else $('#smsg', box).textContent = 'Drag the four corners to the edges of the photo.'; })
    .catch(() => { const m = $('#smsg', box); if (m) m.textContent = 'Drag the four corners to the edges of the photo.'; });
  return new Promise(res => {
    $('#sx', box).onclick = () => { window.removeEventListener('resize', draw); res(null); };
    $('#sok', box).onclick = async () => {
      $('#sok', box).disabled = true; $('#sok', box).textContent = 'Working...'; await sleep(30);
      const out = warpAndClean(work, q);
      box.innerHTML = `<h2>Here is your scan</h2><img src="${out.toDataURL('image/jpeg', .85)}" style="width:100%;border-radius:12px" alt=""><div class="row" style="margin-top:12px"><button class="btn grow" id="use">Use this photo</button><button class="btn ghost" id="redo">Cancel</button></div>`;
      $('#use', box).onclick = () => out.toBlob(b => { window.removeEventListener('resize', draw); res(b); }, 'image/jpeg', .92);
      $('#redo', box).onclick = () => { window.removeEventListener('resize', draw); res(null); };
    };
  });
}

/* ---------- watch one story ---------- */
async function partsSrc(s) {
  if ((!s.parts || !s.parts.length) && s.raw_video) return pub(s.raw_video);
  if (!s.parts || !s.parts.length) return null;
  if (s.parts.length === 1) return pub(s.parts[0]);
  const blobs = await Promise.all(s.parts.map(p => fetch(pub(p)).then(r => { if (!r.ok) throw new Error('missing piece'); return r.blob(); })));
  const url = URL.createObjectURL(new Blob(blobs, {type: baseMime(s.mime)})); cleanup.push(() => URL.revokeObjectURL(url)); return url;
}

/* ---------- state ---------- */
let S = {token: null, data: null, answer: null};
function saveFamily(token, data) {
  try { const all = JSON.parse(localStorage.getItem('lw_families') || '{}'); all[token] = {name: data.family.name, me: data.me.name, role: data.me.role}; localStorage.setItem('lw_families', JSON.stringify(all)); } catch (e) {}
}
function setHeader(famName, meName) {
  $('#famname').textContent = famName || 'Family stories';
  $('#whoami').innerHTML = meName ? `<span class="person-chip"><span class="av">${esc(initials(meName))}</span>${esc(meName)}</span>` : '';
}
async function load(token) {
  const d = await rpc('lw_family', {p_token: token});
  if (!d) throw new Error('This link is not working. Ask the person who invited you for a new one.');
  S = {token, data: d, answer: null}; saveFamily(token, d); setHeader(d.family.name, d.me.name);
  try { await signAll(token, d, d.family.id); } catch (e) { console.warn('file links', e); }
  return d;
}
async function refresh() { if (!S.answer) await load(S.token); }
const person = id => (S.data.people || []).find(p => p.id === id) || {name: 'Someone'};
const storytellers = () => (S.data.people || []).filter(p => p.role === 'storyteller');
const first = n => String(n || '').split(' ')[0];
const isOrg = () => S.data.me.role === 'organizer';
const shared = s => s.status === 'approved' && !s.flag;
const toReview = () => S.data.stories.filter(s => s.about_id === S.data.me.id && !s.reviewed && s.flag !== 'removed');
const openQuestions = () => (S.data.prompts || []).filter(p => p.to_id === S.data.me.id && p.status === 'open');
const needsLook = () => isOrg() ? [
  ...S.data.stories.filter(s => s.flag === 'held').map(s => ({kind: 'story', id: s.id, what: 'Story: ' + (s.title || s.prompt || 'untitled'), why: s.flag_reason})),
  ...(S.data.prompts || []).filter(p => p.status === 'held').map(p => ({kind: 'prompt', id: p.id, what: `Question from ${person(p.from_id).name}: "${p.body}"`, why: 'Automatic check: ' + (p.flag_reason || '')})),
  ...(S.data.held_comments || []).map(c => ({kind: 'comment', id: c.id, what: `Note from ${person(c.person_id).name}: "${c.body}"`, why: 'Automatic check'}))
] : [];
function aboutChoices() { const st = storytellers(); return st.length ? st : [S.data.me]; }
function defaultAbout() { const me = S.data.me; return me.role === 'storyteller' ? me.id : aboutChoices()[0].id; }

function tabs(active) {
  const t = S.token, me = S.data.me, n = toReview().length;
  const items = [['h', '&#9654;', 'Stories'], ['record', '&#9679;', 'Record'], ['slides', '&#128247;', 'Photos']];
  if (me.role === 'storyteller') items.push(['review', '&#128065;', 'Review' + (n ? ` (${n})` : '')]);
  else items.push(['ask', '&#10067;', 'Ask']);
  items.push(['people', '&#128106;', 'Family']);
  const nav = $('#tabs'); nav.hidden = false;
  nav.innerHTML = items.map(([k, i, l]) => `<a href="#/${k}/${t}" class="${k === active ? 'on' : ''}"><b>${i}</b>${l}</a>`).join('');
}
function hideTabs() { $('#tabs').hidden = true; }

/* ---------- router ---------- */
let cleanup = [], routeGen = 0;
function runCleanup() { cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; }
async function route() {
  runCleanup(); window.scrollTo(0, 0);
  const [view, token, extra] = location.hash.replace(/^#\/?/, '').split('?')[0].split('/');
  const my = ++routeGen;
  try {
    if (!view) return viewStart();
    if (view === 'a') { const p = await rpc('lw_prompt', {p_token: token}); if (my !== routeGen) return; return viewAnswer(token, p); }
    await load(token);
    if (my !== routeGen) return; // a newer page was opened while this one loaded
    const views = {h: viewTheater, r: viewQuickRecord, record: viewRecord, slides: viewSlides, people: viewPeople, review: viewReview, ask: viewAsk};
    if (view === 's') return viewStory(extra);
    (views[view] || viewTheater)();
  } catch (e) {
    hideTabs(); app().innerHTML = `<div class="card center"><h2>Hmm, that link didn't open</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="#/">Go to the start page</a></div>`;
  }
}
window.addEventListener('hashchange', route);

/* ---------- start page ---------- */
function viewStart() {
  hideTabs(); setHeader('', '');
  let mine = {}; try { mine = JSON.parse(localStorage.getItem('lw_families') || '{}'); } catch (e) {}
  const list = Object.entries(mine);
  app().innerHTML = `
    <h1>Every family story, saved in two taps</h1>
    <p class="muted">Start a test family and invite up to 2 storytellers by text or email. They record favorite stories right from their phone, and the whole family can add photos and videos, send questions and talk over old pictures like slides.</p>
    ${list.length ? `<div class="card"><h3>Your test families on this phone</h3>${list.map(([t, f]) => `<p><a href="#/h/${esc(t)}"><b>${esc(f.name)}</b></a> <span class="muted small">as ${esc(f.me)}</span></p>`).join('')}</div>` : ''}
    <form class="card stack" id="newfam">
      <h2>Start a test family</h2>
      <div><label>Family name</label><input name="family" required placeholder="The Test Family" maxlength="80"></div>
      <div><label>Your name</label><input name="me" required placeholder="Your first name" maxlength="60"></div>
      <div><label>First storyteller's name (optional)</label><input name="st" placeholder="Grandma June" maxlength="60"></div>
      <button class="btn big" type="submit">Create test family</button>
    </form>`;
  $('#newfam').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target); const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Creating...';
    try { const r = await rpc('lw_create_family', {p_family: f.get('family'), p_name: f.get('me'), p_storyteller: f.get('st')}); location.hash = '#/people/' + r.token; toast('Family created. Bookmark this page to come back.', 4000); }
    catch (err) { b.disabled = false; b.textContent = 'Create test family'; toast(err.message); }
  };
}

/* ---------- theater ---------- */
function statusBadge(s) {
  if (s.flag === 'held') return '<span class="badge changes">Waiting for a quick check</span>';
  if (s.status === 'changes') return '<span class="badge review">Fix asked for</span>';
  return '';
}
const thumbOf = s => (s.edit_status === 'done' && s.final_thumb) ? s.final_thumb : s.thumb;
function editNote(s) {
  if (s.kind !== 'video') return '';
  if (['queued', 'editing', 'needs_setup'].includes(s.edit_status)) return '<span class="badge review">Finished video on the way</span>';
  if (s.edit_status === 'failed' && isOrg()) return '<span class="badge changes">Automatic edit needs a look</span>';
  return '';
}
function storyTitle(s) { return s.title || s.prompt || (s.kind === 'slides' ? 'Photos and memories' : 'A story'); }
function tileHtml(s) {
  const about = person(s.about_id), by = person(s.by_id);
  const th = thumbOf(s), thumb = th ? `style="background-image:url('${pub(th)}')"` : '';
  return `<div class="tile" data-s="${s.id}"><div class="th" ${thumb}>${th ? '' : (s.kind === 'slides' ? '&#128247;' : '&#9654;')}</div><div class="tx"><b>${esc(storyTitle(s))}</b>${esc(about.name)}${by.id !== about.id ? ' &middot; added by ' + esc(by.name) : ''} &middot; ${fmtDate(s.created_at)}${s.duration ? ' &middot; ' + fmtTime(s.final_duration || s.duration) : ''}<br>${statusBadge(s)}${editNote(s)}</div></div>`;
}
function bindTiles() { app().querySelectorAll('[data-s]').forEach(el => el.onclick = () => location.hash = `#/s/${S.token}/${el.dataset.s}`); }
function lookCard() {
  const items = needsLook(); if (!items.length) return '';
  return `<div class="card" style="border-color:var(--accent)"><h3>${items.length} ${items.length === 1 ? 'thing needs' : 'things need'} a quick look</h3>
    <p class="muted small" style="margin-top:0">These are hidden from the family until you keep them.</p>
    ${items.map(i => `<div class="cmt"><b>${esc(i.what)}</b><br><span class="muted small">${esc(i.why || '')}</span>
      <div class="row" style="margin-top:6px"><button class="btn small ok" data-mod="${i.kind}|${i.id}|1">Keep it</button><button class="btn small ghost" data-mod="${i.kind}|${i.id}|0">Take it down</button>${i.kind === 'story' ? `<a class="small" href="#/s/${S.token}/${i.id}">Watch</a>` : ''}</div></div>`).join('')}</div>`;
}
function bindLook() {
  app().querySelectorAll('[data-mod]').forEach(b => b.onclick = async () => {
    const [kind, id, keep] = b.dataset.mod.split('|');
    try { await rpc('lw_moderate', {p_token: S.token, p_kind: kind, p_id: id, p_keep: keep === '1'}); toast(keep === '1' ? 'Kept and shared.' : 'Taken down.'); await refresh(); route(); }
    catch (e) { toast(e.message); }
  });
}
function viewTheater() {
  tabs('h');
  const d = S.data, ok = d.stories.filter(shared), pend = d.stories.filter(s => !shared(s));
  const hero = ok[0], groups = {};
  ok.forEach(s => { (groups[s.about_id] = groups[s.about_id] || []).push(s); });
  const rv = toReview().length, qs = openQuestions().length;
  app().innerHTML = `
    ${lookCard()}
    ${qs ? `<div class="card" style="border-color:var(--accent)"><b>Your family sent you ${qs} ${qs === 1 ? 'question' : 'questions'}.</b> <a href="#/r/${S.token}">Answer ${qs === 1 ? 'it' : 'them'}</a></div>` : ''}
    ${rv ? `<div class="card"><b>${rv} new ${rv === 1 ? 'story about you is' : 'stories about you are'} in the family theater.</b> <a href="#/review/${S.token}">Take a look if you'd like</a></div>` : ''}
    ${hero ? `<div class="hero" data-s="${hero.id}">${thumbOf(hero) ? `<img src="${pub(thumbOf(hero))}" alt="">` : ''}<div class="play"><span>&#9654;</span></div><div class="cap"><small>Newest story</small><h2 style="margin:0">${esc(storyTitle(hero))}</h2>${esc(person(hero.about_id).name)}</div></div>`
      : `<div class="card center"><h2>Your family theater</h2><p class="muted">Every story the family records shows up here right away.</p><a class="btn" href="#/record/${S.token}">Record the first story</a></div>`}
    ${Object.entries(groups).map(([pid, list]) => `<h2 style="margin-top:22px">${esc(person(pid).name)}'s stories</h2><div class="shelf">${list.map(tileHtml).join('')}</div>`).join('')}
    ${pend.length ? `<h2 style="margin-top:22px">Not showing to the family right now</h2><p class="muted small">Waiting for a quick check, or the storyteller asked for a fix.</p><div class="shelf">${pend.map(tileHtml).join('')}</div>` : ''}`;
  bindTiles(); bindLook();
}

/* ---------- questions (prompts) ---------- */
function promptPicker(start) {
  const L = window.LW_PROMPT_LIST || ['Tell us a favorite story.'];
  let i = L.indexOf(start); if (i < 0) i = Math.floor(Math.random() * L.length);
  return {get: () => L[i], next: () => (i = (i + 1 + Math.floor(Math.random() * 7)) % L.length, L[i]), set: q => (i = Math.max(0, L.indexOf(q)), q)};
}
function topicSelect(id) {
  return `<select id="${id}"><option value="">Pick a topic for more questions...</option>${(window.LW_PROMPTS || []).map((c, i) => `<option value="${i}">${esc(c.cat)}</option>`).join('')}</select>`;
}
function topicList(i) { const c = (window.LW_PROMPTS || [])[i]; return c ? c.items : []; }

/* ---------- record ---------- */
function viewQuickRecord() {
  hideTabs();
  const me = S.data.me, qs = openQuestions();
  recorderScreen({
    about: defaultAbout(),
    greeting: `<h1>Hi ${esc(first(me.name))}!</h1>
      ${qs.length ? `<div class="card" style="border-color:var(--accent)"><h3>Your family asked you</h3>${qs.map(p => `<p><a href="#/a/${esc(p.token)}"><b>${esc(p.body)}</b></a><br><span class="muted small">from ${esc(person(p.from_id).name)}${p.media && p.media.length ? ' &middot; with ' + p.media.length + (p.media.length === 1 ? ' attachment' : ' attachments') : ''}</span></p>`).join('')}</div><p class="muted">Or tell any story you like:</p>`
        : `<p class="muted" style="margin-top:0">Pick a question, or tell any story you like. Tap the big button when you're ready.</p>`}`,
    after: `<a class="btn ghost" href="#/h/${S.token}">See the family's stories</a>`
  });
}
function viewRecord() {
  tabs('record');
  recorderScreen({
    about: defaultAbout(), choose: aboutChoices(),
    greeting: `<h1>Record a story</h1><p class="muted" style="margin-top:0">It saves to the cloud while you talk, so nothing is lost.</p>`,
    after: `<a class="btn ghost" href="#/h/${S.token}">Back to stories</a>`
  });
}
function recorderScreen(o) {
  const pp = promptPicker(o.question);
  let about = o.about, q = o.question || pp.get();
  app().innerHTML = `
    <div id="pre">${o.greeting}
      ${o.choose && o.choose.length > 1 ? `<label>Whose story is this?</label><select id="about">${o.choose.map(p => `<option value="${p.id}" ${p.id === about ? 'selected' : ''}>${esc(p.name)}${p.id === S.data.me.id ? ' (me)' : ''}</option>`).join('')}</select>` : ''}
      <div class="prompt" style="margin:12px 0"><small>${o.fixed ? esc(o.fixedLabel) : "Today's question"}</small><span id="q">${esc(q)}</span></div>
      ${o.media || ''}
      ${o.fixed ? '' : `<div class="row" style="margin-bottom:8px"><button class="btn ghost small" id="another">Another question</button><button class="btn ghost small" id="free">I'll tell my own story</button></div>
      <div style="margin-bottom:14px">${topicSelect('topic')}</div>`}
      <button class="btn big" id="go">&#9679;&nbsp; Tap to start recording</button>
      <details style="margin-top:14px"><summary class="muted small">Tips for a great video</summary><ul class="tips"><li>Face a window so the light is on your face.</li><li>Set the phone on something steady at eye level. Turn it sideways if you can.</li><li>A quiet room helps. Turn off the TV.</li></ul></details>
      <p class="small center" style="margin-top:18px"><label for="file" style="display:inline;color:var(--accent2);text-decoration:underline;cursor:pointer">Record with my camera app</label> &nbsp;&middot;&nbsp; <label for="file2" style="display:inline;color:var(--accent2);text-decoration:underline;cursor:pointer">Upload a video I already have</label>
      <input type="file" id="file" accept="video/*" capture="user" hidden><input type="file" id="file2" accept="video/*" hidden></p>
    </div>
    <div id="rec" hidden>
      <div class="stage" id="stage"><video id="pv" playsinline muted autoplay></video><div class="count" id="count"></div><div class="recdot" id="dot" hidden><i></i><span id="clock">0:00</span></div></div>
      <div class="prompt small" style="margin:10px 0;font-size:17px" id="q2"></div>
      <button class="btn big dark" id="stop" disabled>&#9632;&nbsp; I'm done</button>
      <p class="small muted center" id="upmsg"></p>
    </div>
    <div id="post" hidden class="center"></div>`;
  const sel = $('#about'); if (sel) sel.onchange = () => about = sel.value;
  if (!o.fixed) {
    $('#another').onclick = () => { q = pp.next(); $('#q').textContent = q; };
    $('#free').onclick = () => { q = ''; $('#q').textContent = 'Any story you would like to tell.'; };
    $('#topic').onchange = e => { const L = topicList(e.target.value); if (L.length) { q = L[Math.floor(Math.random() * L.length)]; pp.set(q); $('#q').textContent = q; } };
  }
  if (o.onReady) o.onReady();
  $('#go').onclick = () => startRecording();
  $('#file').onchange = e => e.target.files[0] && uploadFile(e.target.files[0]);
  $('#file2').onchange = e => e.target.files[0] && uploadFile(e.target.files[0]);

  let stream, rec, up, story, timer;
  cleanup.push(() => { clearInterval(timer); stopStream(stream); keepAwake(false); leaveGuard = false; });
  const startArgs = mime => ({p_token: S.token, p_kind: 'video', p_about: about, p_prompt: q, p_mime: mime, p_prompt_id: o.promptId || null});
  const thanks = id => {
    const mine = about === S.data.me.id;
    return `<div style="font-size:54px">&#127881;</div><h1>Thank you, ${esc(first(S.data.me.name))}!</h1>
      <p>Your story is saved and in the family theater. ${mine ? 'You can watch it any time, and if anything is not right, just tell us.' : esc(person(about).name) + ' can watch it too and tell us if anything needs fixing.'}</p>
      <div class="stack">${o.fixed ? '' : '<button class="btn big" id="again">Tell another story</button>'}${S.answer ? '' : `<a class="btn ghost" href="#/s/${S.token}/${id}">Watch it now</a>`}${o.after || ''}</div>`;
  };

  async function startRecording() {
    const mime = pickMime();
    $('#go').disabled = true; $('#go').textContent = 'Opening camera...';
    try { stream = await getCamera(); }
    catch (e) { $('#go').disabled = false; $('#go').innerHTML = '&#9679;&nbsp; Tap to start recording'; return toast(cameraError(e), 7000); }
    $('#pre').hidden = true; $('#rec').hidden = false; $('#q2').textContent = q || 'Any story you would like to tell.';
    const pv = $('#pv'); pv.srcObject = stream; pv.play().catch(() => {});
    pv.onloadedmetadata = () => { if (pv.videoWidth > pv.videoHeight) $('#stage').classList.add('land'); };
    try { story = await rpc('lw_start_story2', startArgs(mime)); }
    catch (e) { toast('Could not start: ' + e.message, 6000); return; }
    up = new Uploader(err => { $('#upmsg').textContent = err ? 'Weak signal. Still trying to save...' : (up.total ? `Saved to the cloud as you talk (${(up.done / 1048576).toFixed(1)} MB)` : ''); });
    rec = new StoryRecorder(`${story.family_id}/${story.id}`, up, mime);
    for (const n of [3, 2, 1]) { $('#count').textContent = n; await sleep(800); }
    $('#count').textContent = '';
    rec.start(stream); leaveGuard = true; keepAwake(true);
    $('#dot').hidden = false; $('#stop').disabled = false;
    timer = setInterval(() => $('#clock').textContent = fmtTime(rec.seconds), 500);
    setTimeout(async () => { const b = await frameToJpeg(pv); if (b) { rec.thumb = `${story.family_id}/${story.id}/thumb.jpg`; up.add(rec.thumb, b, 'image/jpeg'); } }, 1500);
    $('#stop').onclick = finish;
  }
  async function finish() {
    $('#stop').disabled = true; clearInterval(timer);
    const secs = rec.seconds; await rec.stop(); stopStream(stream); keepAwake(false);
    $('#rec').hidden = true; const post = $('#post'); post.hidden = false;
    post.innerHTML = `<h2>Saving your story...</h2><div class="bar"><i id="pb"></i></div><p class="muted small" id="pct">Please keep this page open for a moment.</p>`;
    up.onChange = err => { $('#pb').style.width = up.pct + '%'; $('#pct').textContent = err ? 'Weak signal. Still trying, please keep this page open.' : up.pct + '% saved'; };
    up.onChange(); await up.idle();
    await rpc('lw_finish_story', {p_token: S.token, p_story: story.id, p_parts: rec.parts, p_thumb: rec.thumb || null, p_slides: null, p_duration: Math.round(secs), p_title: q || null});
    leaveGuard = false; await refresh();
    post.innerHTML = thanks(story.id); const ag = $('#again'); if (ag) ag.onclick = () => route();
  }
  async function uploadFile(file) {
    const mime = file.type || 'video/mp4';
    $('#pre').hidden = true; const post = $('#post'); post.hidden = false;
    post.innerHTML = `<h2>Saving your video...</h2><div class="bar"><i id="pb"></i></div><p class="muted small" id="pct">Please keep this page open.</p>`;
    try {
      story = await rpc('lw_start_story2', startArgs(mime));
      up = new Uploader(err => { $('#pb').style.width = up.pct + '%'; $('#pct').textContent = err ? 'Weak signal. Still trying...' : up.pct + '% saved'; });
      leaveGuard = true; const pre = `${story.family_id}/${story.id}`;
      const parts = sliceUpload(file, pre, up, mime);
      const {thumb, dur} = await videoThumb(file, pre, up);
      await up.idle();
      await rpc('lw_finish_story', {p_token: S.token, p_story: story.id, p_parts: parts, p_thumb: thumb, p_slides: null, p_duration: dur, p_title: q || null});
      leaveGuard = false; await refresh();
      post.innerHTML = thanks(story.id); const ag = $('#again'); if (ag) ag.onclick = () => route();
    } catch (e) { leaveGuard = false; post.innerHTML = `<p>Something went wrong: ${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button>`; }
  }
}
function sliceUpload(file, prefix, up, mime) {
  const parts = [];
  for (let i = 0, n = 0; i < file.size; i += PART_BYTES, n++) { const p = `${prefix}/part-${String(n).padStart(4, '0')}.${ext(mime)}`; parts.push(p); up.add(p, file.slice(i, i + PART_BYTES), baseMime(mime)); }
  return parts;
}
async function videoThumb(file, prefix, up) {
  let thumb = null, dur = null;
  try {
    const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
    await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(res, 6000); });
    dur = v.duration && isFinite(v.duration) ? Math.round(v.duration) : null; v.currentTime = Math.min(1.5, (v.duration || 2) / 2); await new Promise(r => { v.onseeked = r; setTimeout(r, 3000); });
    const b = await frameToJpeg(v); if (b) { thumb = prefix + '/thumb.jpg'; up.add(thumb, b, 'image/jpeg'); }
  } catch (e) {}
  return {thumb, dur};
}

/* ---------- photos ---------- */
function downscale(fileOrCanvas, maxSide = 2200) {
  return new Promise(async (res, rej) => {
    try {
      let src = fileOrCanvas;
      if (!(src instanceof HTMLCanvasElement)) { src = await loadImage(URL.createObjectURL(fileOrCanvas)); }
      const w = src.naturalWidth || src.width, h = src.naturalHeight || src.height, sc = Math.min(1, maxSide / Math.max(w, h));
      const c = document.createElement('canvas'); c.width = Math.round(w * sc); c.height = Math.round(h * sc);
      c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); c.toBlob(b => res(b), 'image/jpeg', .9);
    } catch (e) { rej(e); }
  });
}
function loadImage(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; }); }

/* Talk over photos like slides. Back and Next work before and while recording. */
function talkOver(box, photos, ctx) {
  let idx = 0, rec = null, stream = null, timer = null; const marks = [];
  box.innerHTML = `
    ${ctx.header || ''}
    <div class="slidestage"><img class="ph" id="ph" src="${photos[0].url}" alt=""><div class="slidecount" id="sc">1 of ${photos.length}</div><div class="bubble mirror" id="bub" hidden><video id="pv" playsinline muted autoplay></video></div><div class="recdot" id="dot" hidden><i></i><span id="clock">0:00</span></div></div>
    <p class="muted small center" id="hint">${esc(ctx.hint || 'Look at each photo and tell what is happening, who is there and what you remember.')}</p>
    <div class="row"><button class="btn ghost" id="bk" ${photos.length > 1 ? '' : 'hidden'}>&#8592; Back</button><button class="btn ghost grow" id="fw" ${photos.length > 1 ? '' : 'hidden'}>Next photo &#8594;</button></div>
    <button class="btn big" id="go" style="margin-top:10px">&#9679;&nbsp; Start talking</button>
    <button class="btn big dark" id="done" hidden style="margin-top:10px">&#9632;&nbsp; I'm done</button>
    <p class="small muted center" id="upmsg"></p>`;
  const show = i => {
    idx = Math.max(0, Math.min(photos.length - 1, i));
    $('#ph', box).src = photos[idx].url; $('#sc', box).textContent = `${idx + 1} of ${photos.length}`;
    $('#bk', box).disabled = idx === 0; $('#fw', box).disabled = idx === photos.length - 1;
    if (rec) { const at = Math.round(rec.seconds * 10) / 10; if (marks.length && marks[marks.length - 1].at === at) marks.pop(); marks.push({photo: photos[idx].path, at}); }
  };
  show(0);
  $('#bk', box).onclick = () => show(idx - 1);
  $('#fw', box).onclick = () => show(idx + 1);
  cleanup.push(() => { clearInterval(timer); stopStream(stream); keepAwake(false); leaveGuard = false; });
  $('#go', box).onclick = async () => {
    $('#go', box).disabled = true;
    try { stream = await getCamera(); } catch (e) { $('#go', box).disabled = false; return toast(cameraError(e), 7000); }
    const pv = $('#pv', box); pv.srcObject = stream; pv.play().catch(() => {}); $('#bub', box).hidden = false;
    ctx.up.onChange = err => { $('#upmsg', box).textContent = err ? 'Weak signal, still saving...' : ''; };
    rec = new StoryRecorder(`${ctx.story.family_id}/${ctx.story.id}`, ctx.up, pickMime());
    rec.start(stream); leaveGuard = true; keepAwake(true);
    marks.push({photo: photos[idx].path, at: 0});
    $('#go', box).hidden = true; $('#done', box).hidden = false; $('#dot', box).hidden = false;
    timer = setInterval(() => $('#clock', box).textContent = fmtTime(rec.seconds), 500);
  };
  $('#done', box).onclick = async () => {
    $('#done', box).disabled = true; clearInterval(timer); const secs = rec.seconds; await rec.stop(); stopStream(stream); keepAwake(false);
    box.innerHTML = `<div class="center"><h2>Saving...</h2><div class="bar"><i id="pb"></i></div><p class="muted small" id="pct">Please keep this page open for a moment.</p></div>`;
    ctx.up.onChange = err => { $('#pb', box).style.width = ctx.up.pct + '%'; $('#pct', box).textContent = err ? 'Weak signal. Still trying...' : ctx.up.pct + '% saved'; };
    ctx.up.onChange(); await ctx.up.idle();
    await rpc('lw_finish_story', {p_token: S.token, p_story: ctx.story.id, p_parts: rec.parts, p_thumb: photos[0].path, p_slides: marks, p_duration: Math.round(secs), p_title: ctx.title || 'Photos and memories'});
    leaveGuard = false; ctx.onSaved && ctx.onSaved();
  };
}

function viewSlides() {
  tabs('slides');
  const me = S.data.me;
  let about = defaultAbout();
  const photos = []; let story = null, up = null;
  app().innerHTML = `
    <div id="pick">
      <h1>Add photos</h1>
      <p class="muted" style="margin-top:0">Add as many photos as you like. Then talk about them like a slideshow, or just save them to the family theater.</p>
      ${aboutChoices().length > 1 ? `<label>Whose story is this?</label><select id="about">${aboutChoices().map(p => `<option value="${p.id}" ${p.id === about ? 'selected' : ''}>${esc(p.name)}${p.id === me.id ? ' (me)' : ''}</option>`).join('')}</select>` : ''}
      <div class="row" style="margin:14px 0"><label class="btn grow" for="lib" style="color:#fff;margin:0">&#128444;&nbsp; Add from my photos</label><label class="btn ghost grow" for="cam" style="margin:0">&#128247;&nbsp; Scan a printed photo</label></div>
      <input type="file" id="lib" accept="image/*" multiple hidden><input type="file" id="cam" accept="image/*" capture="environment" hidden>
      <div class="thumbs" id="thumbs"></div>
      <p class="muted small" id="upm"></p>
      <button class="btn big" id="next" disabled style="margin-top:14px">&#127908;&nbsp; Talk about them</button>
      <button class="btn ghost" id="save" disabled style="margin-top:10px;width:100%">Just save the photos</button>
      <p class="muted small center" style="margin-top:14px">Have a video instead? <a href="#/record/${S.token}">Upload it on the Record page</a>.</p>
    </div>
    <div id="scan" hidden></div>
    <div id="talk" hidden></div>
    <div id="post" hidden class="center"></div>`;
  const sel = $('#about'); if (sel) sel.onchange = e => about = e.target.value;
  const ensureStory = async () => {
    if (story) return story;
    story = await rpc('lw_start_story2', {p_token: S.token, p_kind: 'slides', p_about: about, p_prompt: null, p_mime: pickMime(), p_prompt_id: null});
    up = new Uploader(err => { $('#upm').textContent = err ? 'Weak signal, still saving photos...' : (up.q.length ? `Saving photos... ${up.pct}%` : (photos.length ? 'Photos saved to the cloud.' : '')); });
    return story;
  };
  const addPhoto = async blob => {
    await ensureStory();
    const path = `${story.family_id}/${story.id}/photo-${String(photos.length).padStart(3, '0')}.jpg`;
    photos.push({blob, url: URL.createObjectURL(blob), path}); up.add(path, blob, 'image/jpeg'); drawThumbs();
  };
  const drawThumbs = () => { $('#thumbs').innerHTML = photos.map((p, i) => `<div style="background-image:url('${p.url}')"><span>${i + 1}</span></div>`).join(''); $('#next').disabled = $('#save').disabled = !photos.length; };
  $('#lib').onchange = async e => { for (const f of e.target.files) { try { await addPhoto(await downscale(f)); } catch (err) { toast('One photo could not be read.'); } } e.target.value = ''; };
  $('#cam').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    $('#pick').hidden = true; const box = $('#scan'); box.hidden = false;
    const blob = await scanEditor(box, f);
    box.hidden = true; box.innerHTML = ''; $('#pick').hidden = false;
    if (blob) await addPhoto(blob);
  };
  const saved = async () => {
    await refresh(); const post = $('#post'); $('#pick').hidden = true; $('#talk').hidden = true; post.hidden = false;
    post.innerHTML = `<div style="font-size:54px">&#127881;</div><h1>Saved!</h1><p>It's in the family theater now.</p><div class="stack"><a class="btn" href="#/s/${S.token}/${story.id}">Watch it now</a><button class="btn ghost" id="more">Add more photos</button></div>`;
    $('#more').onclick = () => route();
  };
  $('#next').onclick = () => { $('#pick').hidden = true; const box = $('#talk'); box.hidden = false; talkOver(box, photos, {story, up, onSaved: saved}); };
  $('#save').onclick = async () => {
    $('#save').disabled = true; $('#upm').textContent = 'Saving...'; await up.idle();
    await rpc('lw_finish_story', {p_token: S.token, p_story: story.id, p_parts: [], p_thumb: photos[0].path, p_slides: photos.map((p, i) => ({photo: p.path, at: i * 6})), p_duration: photos.length * 6, p_title: 'Photo album'});
    saved();
  };
}

/* ---------- ask a storyteller a question ---------- */
function viewAsk() {
  tabs('ask');
  const sts = storytellers(), mine = (S.data.prompts || []).filter(p => p.from_id === S.data.me.id);
  if (!sts.length) { app().innerHTML = `<div class="card center"><h2>Add a storyteller first</h2><p class="muted">Questions go to the storytellers on your account.</p><a class="btn" href="#/people/${S.token}">Add a storyteller</a></div>`; return; }
  const media = []; let up = null, folder = null;
  app().innerHTML = `
    <div id="form">
      <h1>Ask a question</h1>
      <p class="muted" style="margin-top:0">Send a question, with photos or a video if you like. They get a link, tap it, and answer on camera.</p>
      <label>Ask</label>${sts.map((p, i) => `<label class="opt ${i === 0 ? 'on' : ''}" style="color:var(--ink)"><input type="checkbox" name="to" value="${p.id}" ${i === 0 ? 'checked' : ''} style="width:auto;margin-right:8px">${esc(p.name)}</label>`).join('')}
      <label>Your question</label><textarea id="qt" rows="3" maxlength="500" placeholder="What do you remember about this day?"></textarea>
      <div class="row" style="margin:8px 0"><button class="btn ghost small" id="idea">Give me an idea</button>${topicSelect('topic')}</div>
      <label>Photos or a video (optional)</label>
      <div class="row"><label class="btn ghost small" for="am" style="margin:0">&#128206; Add photos or a video</label><input type="file" id="am" accept="image/*,video/*" multiple hidden></div>
      <div class="thumbs" id="thumbs" style="margin-top:8px"></div><p class="muted small" id="upm"></p>
      <button class="btn big" id="send" style="margin-top:12px">Send question</button>
    </div>
    <div id="sent" hidden></div>
    ${mine.length ? `<h2 style="margin-top:24px">Questions you sent</h2>${mine.map(p => `<div class="cmt"><b>${esc(p.body)}</b><br><span class="muted small">to ${esc(person(p.to_id).name)} &middot; ${p.status === 'answered' ? 'answered' : p.status === 'held' ? 'waiting for a quick check' : 'not answered yet'}</span></div>`).join('')}` : ''}`;
  app().querySelectorAll('input[name=to]').forEach(c => c.onchange = () => c.parentElement.classList.toggle('on', c.checked));
  const pp = promptPicker();
  $('#idea').onclick = () => $('#qt').value = pp.next();
  $('#topic').onchange = e => { const L = topicList(e.target.value); if (L.length) $('#qt').value = L[Math.floor(Math.random() * L.length)]; };
  const draw = () => $('#thumbs').innerHTML = media.map((m, i) => m.type === 'photo' ? `<div style="background-image:url('${m.url}')"><span>${i + 1}</span></div>` : `<div style="background:#3a302a;display:grid;place-items:center;color:#fff;font-size:28px">&#9654;<span>${i + 1}</span></div>`).join('');
  $('#am').onchange = async e => {
    if (!up) { folder = `${S.data.family.id}/prompts/${crypto.randomUUID ? crypto.randomUUID() : Date.now()}`; up = new Uploader(err => $('#upm').textContent = err ? 'Weak signal, still saving...' : (up.q.length ? `Saving... ${up.pct}%` : 'Saved to the cloud.')); }
    for (const f of e.target.files) {
      const n = media.length;
      try {
        if (f.type.startsWith('video/')) { const parts = sliceUpload(f, `${folder}/v${n}`, up, f.type || 'video/mp4'); media.push({type: 'video', parts, mime: f.type || 'video/mp4', url: null}); }
        else { const b = await downscale(f); const path = `${folder}/p${n}.jpg`; up.add(path, b, 'image/jpeg'); media.push({type: 'photo', path, url: URL.createObjectURL(b)}); }
      } catch (err) { toast('One file could not be read.'); }
    }
    e.target.value = ''; draw();
  };
  $('#send').onclick = async () => {
    const body = $('#qt').value.trim(), to = [...app().querySelectorAll('input[name=to]:checked')].map(c => c.value);
    if (!body) return toast('Type a question first, or tap Give me an idea.');
    if (!to.length) return toast('Pick who to ask.');
    $('#send').disabled = true; $('#send').textContent = 'Sending...';
    try {
      if (up) await up.idle();
      const clean = media.map(m => m.type === 'photo' ? {type: 'photo', path: m.path} : {type: 'video', parts: m.parts, mime: m.mime});
      const res = [];
      for (const id of to) res.push({p: person(id), r: await rpc('lw_send_prompt', {p_token: S.token, p_to: id, p_body: body, p_media: clean})});
      await refresh();
      $('#form').hidden = true; const box = $('#sent'); box.hidden = false;
      box.innerHTML = `<h1>Question saved!</h1>${res.map(({p, r}) => r.status === 'held'
        ? `<div class="card"><b>${esc(p.name)}</b><p class="muted">Our quick check caught a word or phrase in this question (${esc(r.flag_reason)}). The account organizer will look at it before ${esc(first(p.name))} sees it.</p></div>`
        : `<div class="card"><b>Send it to ${esc(p.name)}</b><p class="muted small" style="margin-top:4px">It also shows up next time ${esc(first(p.name))} opens their story link.</p><div class="invite"><a class="btn small" href="sms:?&body=${encodeURIComponent(questionText(p, body, r.token))}">Text it</a><a class="btn small ghost" href="mailto:?subject=${encodeURIComponent('A question for you from ' + first(S.data.me.name))}&body=${encodeURIComponent(questionText(p, body, r.token))}">Email it</a><button class="btn small ghost" data-copy="${esc(questionText(p, body, r.token))}">Copy</button></div></div>`).join('')}
        <button class="btn ghost" id="another">Ask another question</button>`;
      bindCopy(); $('#another').onclick = () => route();
    } catch (e) { $('#send').disabled = false; $('#send').textContent = 'Send question'; toast(e.message, 6000); }
  };
}
function questionText(p, body, token) { return `Hi ${first(p.name)}! ${first(S.data.me.name)} has a question for you: "${body}" Tap here to answer on video: ${linkFor(token, 'a')}`; }
function bindCopy() { app().querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied. Paste it in a text or email.'); } catch (e) { prompt('Copy this message:', b.dataset.copy); } }); }

/* ---------- answer a question (the question link) ---------- */
async function viewAnswer(token, p) {
  hideTabs();
  if (!p) { app().innerHTML = `<div class="card center"><h2>This question link isn't working</h2><p class="muted">It may have been taken down. Ask the person who sent it for a new one.</p></div>`; return; }
  S = {token, answer: p, data: {me: p.to, family: p.family, people: [p.to, p.from].filter(Boolean), stories: [], prompts: []}};
  setHeader(p.family.name, p.to.name);
  try { await signAll(token, p.media || [], p.family.id); } catch (e) { console.warn('file links', e); }
  const photos = (p.media || []).filter(m => m.type === 'photo').map(m => ({path: m.path, url: pub(m.path)}));
  const videos = (p.media || []).filter(m => m.type === 'video');
  const head = `<h1>Hi ${esc(first(p.to.name))}!</h1><div class="prompt" style="margin:12px 0"><small>${esc(p.from ? p.from.name : 'Your family')} asked you</small>${esc(p.body)}</div>`;
  const done = `<div class="center"><div style="font-size:54px">&#127881;</div><h1>Thank you, ${esc(first(p.to.name))}!</h1><p>Your answer is saved and in the family theater.</p></div>`;
  if (photos.length) {
    const story = await rpc('lw_start_story2', {p_token: token, p_kind: 'slides', p_about: p.to.id, p_prompt: p.body, p_mime: pickMime(), p_prompt_id: p.id});
    const up = new Uploader();
    talkOver(app(), photos, {story, up, title: p.body, header: head, hint: 'Talk about each photo. Use Back and Next to move between them.', onSaved: () => app().innerHTML = done});
    return;
  }
  const vids = videos.map((v, i) => `<div class="player" id="pv${i}" style="margin-bottom:10px"><p class="muted small center">Loading the video they sent...</p></div>`).join('');
  recorderScreen({about: p.to.id, question: p.body, fixed: true, fixedLabel: (p.from ? p.from.name : 'Your family') + ' asked you', promptId: p.id,
    greeting: `<h1>Hi ${esc(first(p.to.name))}!</h1>`, media: vids ? `<p class="muted small">Watch what they sent, then tap the big button to answer.</p>${vids}` : '',
    onReady: () => videos.forEach(async (v, i) => { try { const src = await partsSrc(v); $('#pv' + i).innerHTML = `<video controls playsinline src="${src}"></video>`; } catch (e) { $('#pv' + i).innerHTML = '<p class="muted small">The video is still saving.</p>'; } })});
}

/* ---------- watch one story ---------- */
async function viewStory(id) {
  tabs('h');
  const s = S.data.stories.find(x => x.id === id);
  if (!s) { app().innerHTML = `<div class="card center"><p>This story isn't showing right now, or it was taken down.</p><a class="btn" href="#/h/${S.token}">Back to stories</a></div>`; return; }
  const about = person(s.about_id), by = person(s.by_id), me = S.data.me;
  const isAbout = me.id === s.about_id;
  app().innerHTML = `
    <p><a href="#/h/${S.token}">&#8592; All stories</a></p>
    <div id="player" class="player"><p class="muted center">Loading...</p></div>
    <h1 style="margin-top:12px">${esc(storyTitle(s))}</h1>
    <p class="muted" style="margin-top:0">${esc(about.name)}${by.id !== about.id ? ' &middot; added by ' + esc(by.name) : ''} &middot; ${fmtDate(s.created_at)} ${statusBadge(s)}</p>
    ${s.flag === 'held' && s.flag_reason ? `<p class="small muted">Hidden from the family for now. ${esc(s.flag_reason)}</p>` : ''}
    ${isAbout || isOrg() ? `<div class="card stack" id="rv"><h3>${isAbout ? (s.reviewed ? 'Want to change anything?' : 'Take a look if you\'d like') : 'Storyteller review'}</h3>
       <p class="small muted" style="margin:0">${shared(s) ? 'This is already in the family theater.' : 'This is not showing to the family right now.'} If something isn't right, tell us and we'll hide it until it's fixed.</p>
       ${s.status === 'changes' || !s.reviewed ? `<button class="btn ok" id="okb">&#10003;&nbsp; Looks good</button>` : ''}
       <button class="btn ghost" id="chg">Something's not right</button>
       <div id="chgbox" hidden class="stack"><label>Tell us what to fix</label><textarea id="chgt" rows="3" placeholder="For example: It was 1962, not 1965. Please leave out the part about..."></textarea>
         <div class="row"><button class="btn ghost small" id="vn">&#127908; Record a voice note</button><span class="small muted" id="vnm"></span></div>
         <button class="btn dark" id="send">Hide it and ask for a fix</button></div></div>`
      : `<p class="small" style="margin:8px 0"><a href="#" id="rep">Report a problem with this story</a></p><div id="repbox" class="card stack" hidden><label>What's wrong? For example, something untrue or unkind.</label><textarea id="rept" rows="2"></textarea><button class="btn dark small" id="repsend">Hide it and send to the organizer</button></div>`}
    <div class="card"><h3>Family notes</h3><div id="cm">${(s.comments || []).map(c => `<div class="cmt"><b>${esc(person(c.person_id).name)}</b> <span class="muted small">${fmtDate(c.created_at)}${c.kind === 'approved' ? ' &middot; said it looks good' : c.kind === 'changes' ? ' &middot; asked for a fix' : ''}${c.held ? ' &middot; waiting for a quick check' : ''}</span><br>${esc(c.body || '')}${c.audio ? `<br><audio controls preload="none" src="${pub(c.audio.path)}"></audio>` : ''}</div>`).join('') || '<p class="muted small">No notes yet.</p>'}</div>
      <div class="row" style="margin-top:8px"><input id="ct" class="grow" placeholder="Add a kind note or a memory"><button class="btn small" id="cs">Post</button></div></div>`;
  playStory(s, $('#player'));
  $('#cs').onclick = async () => { const t = $('#ct').value.trim(); if (!t) return; await rpc('lw_comment', {p_token: S.token, p_story: s.id, p_body: t}); await refresh(); viewStory(id); toast('Posted'); };
  const rep = $('#rep');
  if (rep) {
    rep.onclick = e => { e.preventDefault(); $('#repbox').hidden = false; rep.hidden = true; };
    $('#repsend').onclick = async () => { await rpc('lw_report', {p_token: S.token, p_story: s.id, p_reason: $('#rept').value.trim()}); toast('Thank you. It is hidden until the organizer takes a look.', 4000); await refresh(); location.hash = '#/h/' + S.token; };
  }
  if ($('#rv')) {
    const okb = $('#okb'); if (okb) okb.onclick = async () => { await rpc('lw_review', {p_token: S.token, p_story: s.id, p_ok: true, p_body: null, p_audio: null}); toast('Thank you!'); await refresh(); viewStory(id); };
    $('#chg').onclick = () => { $('#chgbox').hidden = false; $('#chg').hidden = true; };
    let voice = null, arec = null, astream = null;
    cleanup.push(() => stopStream(astream));
    $('#vn').onclick = async () => {
      if (arec && arec.mr && arec.mr.state === 'recording') {
        await arec.stop(); stopStream(astream); $('#vn').innerHTML = '&#127908; Record again'; $('#vnm').textContent = 'Saving voice note...';
        await arec.up.idle(); voice = {path: arec.parts[0], mime: arec.mime}; $('#vnm').textContent = 'Voice note ready to send.'; return;
      }
      try { astream = await getCamera(true); } catch (e) { return toast(cameraError(e), 6000); }
      const up = new Uploader(); arec = new StoryRecorder(`${S.data.family.id}/${s.id}/voice-${Date.now()}`, up, pickAudioMime()); arec.up = up;
      arec.start(astream, {audioOnly: true}); $('#vn').innerHTML = '&#9632; Stop voice note'; $('#vnm').textContent = 'Recording... tap stop when done.';
    };
    $('#send').onclick = async () => {
      const t = $('#chgt').value.trim(); if (!t && !voice) return toast('Type a note or record a voice note first.');
      await rpc('lw_review', {p_token: S.token, p_story: s.id, p_ok: false, p_body: t || null, p_audio: voice});
      toast('Thank you! It is hidden until we fix it.', 4000); await refresh(); viewStory(id);
    };
  }
}
async function playStory(s, box) {
  const slides = Array.isArray(s.slides) ? s.slides : [];
  try {
    if (s.kind === 'slides' && slides.length) {
      const src = await partsSrc(s); // null for a photo album with no talking
      box.innerHTML = `<div class="slidestage"><img class="ph kb" id="pa" alt=""><img class="ph kb" id="pb2" alt="" style="opacity:0">${src ? '<div class="bubble"><video id="tv" playsinline preload="auto"></video></div>' : ''}<div class="slidecount" id="sc"></div><div id="pl" style="position:absolute;inset:0;display:grid;place-items:center;cursor:pointer"><span style="width:72px;height:72px;border-radius:50%;background:#fffd;color:#8a3b1f;display:grid;place-items:center;font-size:28px;padding-left:5px">&#9654;</span></div></div>
        <div class="row" style="margin-top:8px"><button class="btn ghost small" id="pbk">&#8592; Previous photo</button><span class="grow center small muted">Tap the picture to play or pause</span><button class="btn ghost small" id="pfw">Next photo &#8594;</button></div>`;
      const a = $('#pa'), b = $('#pb2'); let cur = -1, front = a;
      const show = i => { if (i === cur) return; cur = i; const back = front === a ? b : a; back.src = pub(slides[i].photo); back.style.opacity = 1; front.style.opacity = 0; front = back; $('#sc').textContent = `${i + 1} of ${slides.length}`; };
      show(0);
      const pl = $('#pl'), stage = box.querySelector('.slidestage');
      if (src) {
        const v = $('#tv'); v.src = src;
        const idxAt = t => { let i = 0; slides.forEach((m, k) => { if (t >= m.at) i = k; }); return i; };
        v.ontimeupdate = () => show(idxAt(v.currentTime));
        stage.onclick = () => { if (v.paused) { v.play(); pl.style.display = 'none'; } else { v.pause(); pl.style.display = 'grid'; } };
        v.onended = () => pl.style.display = 'grid';
        $('#pbk').onclick = () => { const i = Math.max(0, idxAt(v.currentTime) - 1); v.currentTime = slides[i].at + 0.05; show(i); };
        $('#pfw').onclick = () => { const i = Math.min(slides.length - 1, idxAt(v.currentTime) + 1); v.currentTime = slides[i].at + 0.05; show(i); };
      } else {
        let timer = null; const step = d => show((cur + d + slides.length) % slides.length);
        const playing = () => !!timer;
        stage.onclick = () => { if (playing()) { clearInterval(timer); timer = null; pl.style.display = 'grid'; } else { timer = setInterval(() => step(1), 5000); pl.style.display = 'none'; } };
        cleanup.push(() => clearInterval(timer));
        $('#pbk').onclick = () => step(-1); $('#pfw').onclick = () => step(1);
      }
    } else if (s.edit_status === 'done' && s.final_video) {
      const fv = pub(s.final_video), poster = s.final_thumb ? pub(s.final_thumb) : '';
      const raw = `<p class="small center" style="margin:6px 0"><a href="#" id="rawv">Watch the original recording</a></p>`;
      box.innerHTML = s.final_video.startsWith('bunny:')
        ? `<div style="position:relative;padding-top:56.25%"><iframe src="${esc(fv)}" loading="lazy" style="border:0;position:absolute;inset:0;width:100%;height:100%" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen></iframe></div>${raw}`
        : `<video controls playsinline preload="metadata" ${poster ? `poster="${poster}"` : ''} src="${fv}"></video>${raw}`;
      $('#rawv', box).onclick = async e => {
        e.preventDefault(); const src = await partsSrc(s); if (!src) return;
        box.innerHTML = src.includes('mediadelivery.net')
          ? `<div style="position:relative;padding-top:56.25%"><iframe src="${esc(src)}" style="border:0;position:absolute;inset:0;width:100%;height:100%" allow="autoplay;encrypted-media;picture-in-picture" allowfullscreen></iframe></div>`
          : `<video controls playsinline preload="metadata" src="${src}"></video>`;
      };
    } else {
      const src = await partsSrc(s);
      box.innerHTML = src ? `<video controls playsinline preload="metadata" ${s.thumb ? `poster="${pub(s.thumb)}"` : ''} src="${src}"></video>` : '<p class="muted center">No video in this story.</p>';
    }
  } catch (e) { box.innerHTML = `<p class="muted center">The video is still saving. Try again in a minute.</p>`; }
}

/* ---------- storyteller's optional review list ---------- */
function viewReview() {
  tabs('review');
  const mine = toReview();
  app().innerHTML = `<h1>Stories about you</h1><p class="muted" style="margin-top:0">These are already in the family theater. Take a look whenever you like. If something isn't right, just tell us and we'll hide it until it's fixed.</p>
    ${mine.length ? `<div class="shelf">${mine.map(tileHtml).join('')}</div>` : '<div class="card center"><p>You have seen everything. Thank you!</p><a class="btn" href="#/record/' + S.token + '">Record a story</a></div>'}`;
  bindTiles();
}

/* ---------- people and invites ---------- */
function inviteText(p) {
  const fam = S.data.family.name;
  return p.role === 'storyteller'
    ? `Hi ${first(p.name)}! Tap this link to record a favorite story for ${fam}. One tap to open, one tap to start: ${linkFor(p.token, 'r')}`
    : `Hi ${first(p.name)}! ${first(S.data.me.name)} invited you to ${fam}'s story page. You can watch stories, add photos and videos, and send questions: ${linkFor(p.token, 'h')}`;
}
function viewPeople() {
  tabs('people');
  const me = S.data.me, org = isOrg(), st = me.role === 'storyteller', canInvite = org || st;
  const nSt = storytellers().length, full = nSt >= 2;
  const roleName = r => r === 'organizer' ? 'Organizer' : r === 'storyteller' ? 'Storyteller' : 'Family or friend';
  const roleBtn = p => {
    if (!org || p.id === me.id || p.role === 'organizer') return '';
    if (p.role === 'storyteller') return `<button class="btn small ghost" data-role="${p.id}|family">Change to family or friend</button>`;
    return full ? '' : `<button class="btn small ghost" data-role="${p.id}|storyteller">Make a storyteller</button>`;
  };
  app().innerHTML = `<h1>${esc(S.data.family.name)}</h1>
    ${org ? `<div class="card small" style="background:#fff"><b>Your private link:</b> bookmark this page or save this link to come back.<br><code style="word-break:break-all">${esc(linkFor(S.token, 'h'))}</code></div>` : ''}
    <p class="muted small">${nSt} of 2 storytellers, chosen by the organizer. Unlimited family and friends, and anyone can add photos and videos.</p>
    ${S.data.people.map(p => `<div class="card"><div class="row"><span class="av">${esc(initials(p.name))}</span><div class="grow"><b>${esc(p.name)}</b>${p.id === me.id ? ' (you)' : ''}<br><span class="muted small">${roleName(p.role)} &middot; ${S.data.stories.filter(s => s.about_id === p.id).length} stories${p.invited_by && p.invited_by !== p.id ? ' &middot; invited by ' + esc(person(p.invited_by).name) : ''}</span></div></div>
      ${p.token && p.id !== me.id ? `<div class="invite"><a class="btn small" href="sms:?&body=${encodeURIComponent(inviteText(p))}">Text invite</a><a class="btn small ghost" href="mailto:?subject=${encodeURIComponent('Your link for ' + S.data.family.name)}&body=${encodeURIComponent(inviteText(p))}">Email invite</a><button class="btn small ghost" data-copy="${esc(inviteText(p))}">Copy</button><a class="btn small ghost" href="${esc(linkFor(p.token, p.role === 'storyteller' ? 'r' : 'h'))}" target="_blank">Open as ${esc(first(p.name))}</a></div>` : ''}
      ${roleBtn(p) ? `<div class="invite">${roleBtn(p)}</div>` : ''}</div>`).join('')}
    ${canInvite ? `<form class="card stack" id="add"><h3>${org ? 'Add someone' : 'Invite family or a friend'}</h3>
      <div><label>Name</label><input name="name" required maxlength="60" placeholder="Name"></div>
      ${org ? `<div><label>They are a...</label><select name="role">${full ? '' : '<option value="storyteller">Storyteller (gets a record-a-story link)</option>'}<option value="family" ${full ? 'selected' : ''}>Family or friend (watches, adds photos and videos, sends questions)</option></select></div>
      ${full ? '<p class="muted small">This account has its 2 storytellers. Anyone else joins as family or a friend.</p>' : ''}` : '<input type="hidden" name="role" value="family"><p class="muted small">They can watch your stories, add photos and videos, and send you questions.</p>'}
      <button class="btn">Add and get their link</button>
      <p class="muted small">Each person gets their own private link, with no password to remember.</p></form>`
      : `<div class="card small muted">To invite someone, ask the organizer or one of the storytellers to send them a link.</div>`}`;
  bindCopy();
  app().querySelectorAll('[data-role]').forEach(b => b.onclick = async () => {
    const [id, role] = b.dataset.role.split('|');
    try { await rpc('lw_set_role', {p_token: S.token, p_person: id, p_role: role}); await refresh(); viewPeople(); toast(role === 'storyteller' ? 'They are a storyteller now. Send them their new link.' : 'Changed to family or friend.'); }
    catch (err) { toast(err.message, 6000); }
  });
  const add = $('#add');
  if (add) add.onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await rpc('lw_add_person', {p_token: S.token, p_name: f.get('name'), p_role: f.get('role') || 'family'}); await refresh(); viewPeople(); toast('Added. Now send them their invite.'); }
    catch (err) { toast(err.message, 6000); }
  };
}

route();
