/* Legacy Works story app: test prototype.
   Data lives in a test Supabase project. Every request goes through
   database functions that check the person's private link code. */
'use strict';
const SB = 'https://whgnxqgtiephogeogksa.supabase.co';
const KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6IndoZ254cWd0aWVwaG9nZW9na3NhIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTc5ODI3NDgsImV4cCI6MjExMzU1ODc0OH0.d3pEAD6bELKN-JQRpPzxtLacWE1DIFeYaHHmr1Qp39M';
const PART_BYTES = 6 * 1024 * 1024;

const PROMPTS = [
  'What is your favorite Christmas memory?',
  'Tell us about the house you grew up in.',
  'How did you meet the love of your life?',
  'What was your very first job, and what did it teach you?',
  'Who was your best friend growing up, and what did you two do?',
  'What is a family tradition you hope never stops?',
  'Tell us about a time you laughed so hard you cried.',
  'What was school like when you were ten years old?',
  'What is the best advice anyone ever gave you?',
  'Tell us about your parents. What were they like?',
  'What was your favorite car, and where did you drive it?',
  'Tell us about the day one of your children was born.',
  'What is a meal that always makes you think of home?',
  'Where is the most beautiful place you have ever been?',
  'What is something you are really proud of?',
  'Tell us about a pet you loved.',
  'What songs did you dance to when you were young?',
  'What do you want your great-grandchildren to know about you?'
];

/* ---------- small helpers ---------- */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const app = () => $('#app');
const initials = n => String(n || '?').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
const pub = p => `${SB}/storage/v1/object/public/media/${p}`;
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
  const r = await fetch(`${SB}/storage/v1/object/media/${path}`, {method: 'POST', headers: {apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': type || blob.type || 'application/octet-stream', 'cache-control': 'max-age=31536000'}, body: blob});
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

/* ---------- state ---------- */
let S = {token: null, data: null};
function saveFamily(token, data) {
  try { const all = JSON.parse(localStorage.getItem('lw_families') || '{}'); all[token] = {name: data.family.name, me: data.me.name, role: data.me.role}; localStorage.setItem('lw_families', JSON.stringify(all)); } catch (e) {}
}
async function load(token, force) {
  if (!force && S.token === token && S.data) return S.data;
  const d = await rpc('lw_family', {p_token: token});
  if (!d) throw new Error('This link is not working. Ask the person who invited you for a new one.');
  S = {token, data: d}; saveFamily(token, d);
  $('#famname').textContent = d.family.name;
  $('#whoami').innerHTML = `<span class="person-chip"><span class="av">${esc(initials(d.me.name))}</span>${esc(d.me.name)}</span>`;
  return d;
}
const person = id => (S.data.people || []).find(p => p.id === id) || {name: 'Someone'};
const storytellers = () => (S.data.people || []).filter(p => p.role === 'storyteller');
const waitingForMe = () => S.data.stories.filter(s => (s.status === 'review' || s.status === 'changes') && (s.about_id === S.data.me.id));

function tabs(active) {
  const t = S.token, me = S.data.me, n = waitingForMe().length;
  const items = [['theater', '&#9654;', 'Stories'], ['record', '&#9679;', 'Record'], ['slides', '&#128247;', 'Photos'], ['people', '&#128106;', 'Family']];
  if (me.role === 'storyteller' || n) items.splice(1, 0, ['review', '&#10003;', 'Review' + (n ? ` (${n})` : '')]);
  const nav = $('#tabs'); nav.hidden = false;
  nav.innerHTML = items.map(([k, i, l]) => `<a href="#/${k === 'theater' ? 'h' : k}/${t}" class="${k === active ? 'on' : ''}"><b>${i}</b>${l}</a>`).join('');
}
function hideTabs() { $('#tabs').hidden = true; }

/* ---------- router ---------- */
let cleanup = [], routeGen = 0;
function runCleanup() { cleanup.forEach(f => { try { f(); } catch (e) {} }); cleanup = []; }
async function route() {
  runCleanup(); window.scrollTo(0, 0);
  const parts = location.hash.replace(/^#\/?/, '').split('/');
  const [view, token, extra] = parts;
  const my = ++routeGen;
  try {
    if (!view) return viewStart();
    await load(token, true);
    if (my !== routeGen) return; // a newer page was opened while this one loaded
    if (view === 'h') return viewTheater();
    if (view === 'r') return viewQuickRecord();
    if (view === 'record') return viewRecord();
    if (view === 'slides') return viewSlides();
    if (view === 'people') return viewPeople();
    if (view === 'review') return viewReview();
    if (view === 's') return viewStory(extra);
    viewTheater();
  } catch (e) {
    hideTabs(); app().innerHTML = `<div class="card center"><h2>Hmm, that link didn't open</h2><p class="muted">${esc(e.message)}</p><a class="btn" href="#/">Go to the start page</a></div>`;
  }
}
window.addEventListener('hashchange', route);

/* ---------- start page ---------- */
function viewStart() {
  hideTabs(); $('#famname').textContent = 'Family stories'; $('#whoami').textContent = '';
  let mine = {}; try { mine = JSON.parse(localStorage.getItem('lw_families') || '{}'); } catch (e) {}
  const list = Object.entries(mine);
  app().innerHTML = `
    <h1>Every family story, saved in two taps</h1>
    <p class="muted">Start a test family, invite a storyteller by text or email, and they record a story right from their phone. Family can add photos and talk over them like slides. The storyteller sees each video before the family does.</p>
    ${list.length ? `<div class="card"><h3>Your test families on this phone</h3>${list.map(([t, f]) => `<p><a href="#/h/${esc(t)}"><b>${esc(f.name)}</b></a> <span class="muted small">as ${esc(f.me)}</span></p>`).join('')}</div>` : ''}
    <form class="card stack" id="newfam">
      <h2>Start a test family</h2>
      <div><label>Family name</label><input name="family" required placeholder="The Test Family" maxlength="80"></div>
      <div><label>Your name</label><input name="me" required placeholder="Your first name" maxlength="60"></div>
      <div><label>Storyteller's name (optional)</label><input name="st" placeholder="Grandma June" maxlength="60"></div>
      <button class="btn big" type="submit">Create test family</button>
    </form>`;
  $('#newfam').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target); const b = e.target.querySelector('button'); b.disabled = true; b.textContent = 'Creating...';
    try { const r = await rpc('lw_create_family', {p_family: f.get('family'), p_name: f.get('me'), p_storyteller: f.get('st')}); location.hash = '#/people/' + r.token; toast('Family created. Bookmark this page to come back.', 4000); }
    catch (err) { b.disabled = false; b.textContent = 'Create test family'; toast(err.message); }
  };
}

/* ---------- theater ---------- */
function tileHtml(s) {
  const about = person(s.about_id), by = person(s.by_id);
  const title = s.title || s.prompt || (s.kind === 'slides' ? 'Photos and memories' : 'A story');
  const thumb = s.thumb ? `style="background-image:url('${pub(s.thumb)}')"` : '';
  const badge = s.status === 'approved' ? '' : `<span class="badge ${s.status}">${s.status === 'review' ? 'Waiting for ' + esc(about.name.split(' ')[0]) + "'s OK" : 'Changes asked'}</span>`;
  return `<div class="tile" data-s="${s.id}"><div class="th" ${thumb}>${s.thumb ? '' : (s.kind === 'slides' ? '&#128247;' : '&#9654;')}</div><div class="tx"><b>${esc(title)}</b>${esc(about.name)}${by.id !== about.id ? ' &middot; added by ' + esc(by.name) : ''} &middot; ${fmtDate(s.created_at)}${s.duration ? ' &middot; ' + fmtTime(s.duration) : ''}<br>${badge}</div></div>`;
}
function bindTiles() { app().querySelectorAll('[data-s]').forEach(el => el.onclick = () => location.hash = `#/s/${S.token}/${el.dataset.s}`); }
function viewTheater() {
  tabs('theater');
  const d = S.data, ok = d.stories.filter(s => s.status === 'approved'), pend = d.stories.filter(s => s.status !== 'approved');
  const hero = ok[0];
  const groups = {};
  ok.forEach(s => { (groups[s.about_id] = groups[s.about_id] || []).push(s); });
  const wait = waitingForMe();
  app().innerHTML = `
    ${wait.length ? `<div class="card" style="border-color:var(--accent)"><b>${wait.length} new ${wait.length === 1 ? 'story is' : 'stories are'} ready for your OK.</b> <a href="#/review/${S.token}">See ${wait.length === 1 ? 'it' : 'them'}</a></div>` : ''}
    ${hero ? `<div class="hero" data-s="${hero.id}">${hero.thumb ? `<img src="${pub(hero.thumb)}" alt="">` : ''}<div class="play"><span>&#9654;</span></div><div class="cap"><small>Newest story</small><h2 style="margin:0">${esc(hero.title || hero.prompt || 'A story')}</h2>${esc(person(hero.about_id).name)}</div></div>`
      : `<div class="card center"><h2>Your family theater</h2><p class="muted">Stories show up here once the storyteller says they look good.</p><a class="btn" href="#/record/${S.token}">Record the first story</a></div>`}
    ${Object.entries(groups).map(([pid, list]) => `<h2 style="margin-top:22px">${esc(person(pid).name)}'s stories</h2><div class="shelf">${list.map(tileHtml).join('')}</div>`).join('')}
    ${pend.length ? `<h2 style="margin-top:22px">Not shared yet</h2><p class="muted small">Only you and the storyteller can see these until the storyteller says they look good.</p><div class="shelf">${pend.map(tileHtml).join('')}</div>` : ''}`;
  bindTiles();
}

/* ---------- quick record (the invite link) ---------- */
function promptPicker(start) {
  let i = PROMPTS.indexOf(start); if (i < 0) i = Math.floor(Math.random() * PROMPTS.length);
  return {get: () => PROMPTS[i], next: () => (i = (i + 1) % PROMPTS.length, PROMPTS[i])};
}
function viewQuickRecord() {
  hideTabs();
  const me = S.data.me;
  recorderScreen({
    about: me.role === 'storyteller' ? me.id : (storytellers()[0] || me).id,
    greeting: `<h1>Hi ${esc(me.name.split(' ')[0])}!</h1><p class="muted" style="margin-top:0">Pick a question, or tell any story you like. Tap the big button when you're ready.</p>`,
    after: `<a class="btn ghost" href="#/h/${S.token}">See the family's stories</a>`
  });
}
function viewRecord() {
  tabs('record');
  const sts = S.data.people.filter(p => p.role !== 'organizer' || p.id === S.data.me.id);
  const def = S.data.me.role === 'storyteller' ? S.data.me.id : (storytellers()[0] || S.data.me).id;
  recorderScreen({
    about: def, choose: sts,
    greeting: `<h1>Record a story</h1><p class="muted" style="margin-top:0">It saves to the cloud while you talk, so nothing is lost.</p>`,
    after: `<a class="btn ghost" href="#/h/${S.token}">Back to stories</a>`
  });
}
function recorderScreen(o) {
  const pp = promptPicker(new URLSearchParams(location.hash.split('?')[1] || '').get('q'));
  let about = o.about;
  app().innerHTML = `
    <div id="pre">${o.greeting}
      ${o.choose && o.choose.length > 1 ? `<label>Whose story is this?</label><select id="about">${o.choose.map(p => `<option value="${p.id}" ${p.id === about ? 'selected' : ''}>${esc(p.name)}${p.id === S.data.me.id ? ' (me)' : ''}</option>`).join('')}</select>` : ''}
      <div class="prompt" style="margin:12px 0"><small>Today's question</small><span id="q">${esc(pp.get())}</span></div>
      <div class="row" style="margin-bottom:14px"><button class="btn ghost small" id="another">Another question</button><button class="btn ghost small" id="free">I'll tell my own story</button></div>
      <button class="btn big" id="go">&#9679;&nbsp; Tap to start recording</button>
      <details style="margin-top:14px"><summary class="muted small">Tips for a great video</summary><ul class="tips"><li>Face a window so the light is on your face.</li><li>Set the phone on something steady at eye level. Turn it sideways if you can.</li><li>A quiet room helps. Turn off the TV.</li></ul></details>
      <p class="small center" style="margin-top:18px"><label for="file" style="display:inline;color:var(--accent2);text-decoration:underline;cursor:pointer">Use my camera app instead</label><input type="file" id="file" accept="video/*" capture="user" hidden></p>
    </div>
    <div id="rec" hidden>
      <div class="stage" id="stage"><video id="pv" playsinline muted autoplay></video><div class="count" id="count"></div><div class="recdot" id="dot" hidden><i></i><span id="clock">0:00</span></div></div>
      <div class="prompt small" style="margin:10px 0;font-size:17px" id="q2"></div>
      <button class="btn big dark" id="stop" disabled>&#9632;&nbsp; I'm done</button>
      <p class="small muted center" id="upmsg"></p>
    </div>
    <div id="post" hidden class="center"></div>`;
  const sel = $('#about'); if (sel) sel.onchange = () => about = sel.value;
  let q = pp.get();
  $('#another').onclick = () => { q = pp.next(); $('#q').textContent = q; };
  $('#free').onclick = () => { q = ''; $('#q').textContent = 'Any story you would like to tell.'; };
  $('#go').onclick = () => startRecording();
  $('#file').onchange = e => e.target.files[0] && uploadFile(e.target.files[0]);

  let stream, rec, up, story, timer;
  cleanup.push(() => { clearInterval(timer); stopStream(stream); keepAwake(false); leaveGuard = false; });

  async function startRecording() {
    const mime = pickMime();
    $('#go').disabled = true; $('#go').textContent = 'Opening camera...';
    try { stream = await getCamera(); }
    catch (e) { $('#go').disabled = false; $('#go').innerHTML = '&#9679;&nbsp; Tap to start recording'; return toast(cameraError(e), 7000); }
    $('#pre').hidden = true; $('#rec').hidden = false; $('#q2').textContent = q || 'Any story you would like to tell.';
    const pv = $('#pv'); pv.srcObject = stream; pv.play().catch(() => {});
    pv.onloadedmetadata = () => { if (pv.videoWidth > pv.videoHeight) $('#stage').classList.add('land'); };
    try { story = await rpc('lw_start_story', {p_token: S.token, p_kind: 'video', p_about: about, p_prompt: q, p_mime: mime}); }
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
    leaveGuard = false; await load(S.token, true);
    const aboutP = person(about), mine = about === S.data.me.id;
    post.innerHTML = `<div style="font-size:54px">&#127881;</div><h1>Thank you, ${esc(S.data.me.name.split(' ')[0])}!</h1>
      <p>Your story is saved. ${mine ? "We'll turn it into a finished video and show it to you first. Nobody else sees it until you say it looks good." : `${esc(aboutP.name)} will see it first and can say if anything needs fixing.`}</p>
      <div class="stack"><button class="btn big" id="again">Tell another story</button><a class="btn ghost" href="#/s/${S.token}/${story.id}">Watch it now</a>${o.after || ''}</div>`;
    $('#again').onclick = () => route();
  }
  async function uploadFile(file) {
    const mime = file.type || 'video/mp4';
    $('#pre').hidden = true; const post = $('#post'); post.hidden = false;
    post.innerHTML = `<h2>Saving your video...</h2><div class="bar"><i id="pb"></i></div><p class="muted small" id="pct">Please keep this page open.</p>`;
    try {
      story = await rpc('lw_start_story', {p_token: S.token, p_kind: 'video', p_about: about, p_prompt: q, p_mime: mime});
      up = new Uploader(err => { $('#pb').style.width = up.pct + '%'; $('#pct').textContent = err ? 'Weak signal. Still trying...' : up.pct + '% saved'; });
      leaveGuard = true; const parts = []; const pre = `${story.family_id}/${story.id}`;
      for (let i = 0, n = 0; i < file.size; i += PART_BYTES, n++) { const p = `${pre}/part-${String(n).padStart(4, '0')}.${ext(mime)}`; parts.push(p); up.add(p, file.slice(i, i + PART_BYTES), baseMime(mime)); }
      let thumb = null, dur = null;
      try {
        const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = URL.createObjectURL(file);
        await new Promise((res, rej) => { v.onloadeddata = res; v.onerror = rej; setTimeout(res, 6000); });
        dur = v.duration; v.currentTime = Math.min(1.5, (v.duration || 2) / 2); await new Promise(r => { v.onseeked = r; setTimeout(r, 3000); });
        const b = await frameToJpeg(v); if (b) { thumb = pre + '/thumb.jpg'; up.add(thumb, b, 'image/jpeg'); }
      } catch (e) {}
      await up.idle();
      await rpc('lw_finish_story', {p_token: S.token, p_story: story.id, p_parts: parts, p_thumb: thumb, p_slides: null, p_duration: dur && isFinite(dur) ? Math.round(dur) : null, p_title: q || null});
      leaveGuard = false; await load(S.token, true);
      post.innerHTML = `<div style="font-size:54px">&#127881;</div><h1>Saved!</h1><p>Your video is in the cloud.</p><div class="stack"><a class="btn" href="#/s/${S.token}/${story.id}">Watch it</a>${o.after || ''}</div>`;
    } catch (e) { leaveGuard = false; post.innerHTML = `<p>Something went wrong: ${esc(e.message)}</p><button class="btn" onclick="location.reload()">Try again</button>`; }
  }
}

/* ---------- photo slides ---------- */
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

function viewSlides() {
  tabs('slides');
  const me = S.data.me;
  const sts = S.data.people;
  let about = me.role === 'storyteller' ? me.id : (storytellers()[0] || me).id;
  const photos = []; // {blob, url, path}
  let story = null, up = null;
  app().innerHTML = `
    <div id="pick">
      <h1>Talk over your photos</h1>
      <p class="muted" style="margin-top:0">Add a few photos, then record yourself telling what is happening in each one. Tap "Next photo" as you go, like a slideshow.</p>
      <label>Whose story is this?</label><select id="about">${sts.map(p => `<option value="${p.id}" ${p.id === about ? 'selected' : ''}>${esc(p.name)}${p.id === me.id ? ' (me)' : ''}</option>`).join('')}</select>
      <div class="row" style="margin:14px 0"><label class="btn grow" for="lib" style="color:#fff;margin:0">&#128444;&nbsp; Add from my photos</label><label class="btn ghost grow" for="cam" style="margin:0">&#128247;&nbsp; Scan a printed photo</label></div>
      <input type="file" id="lib" accept="image/*" multiple hidden><input type="file" id="cam" accept="image/*" capture="environment" hidden>
      <div class="thumbs" id="thumbs"></div>
      <p class="muted small" id="upm"></p>
      <button class="btn big" id="next" disabled style="margin-top:14px">Next: talk about them</button>
    </div>
    <div id="scan" hidden></div>
    <div id="talk" hidden></div>
    <div id="post" hidden class="center"></div>`;
  $('#about').onchange = e => about = e.target.value;
  const ensureStory = async () => {
    if (story) return story;
    story = await rpc('lw_start_story', {p_token: S.token, p_kind: 'slides', p_about: about, p_prompt: null, p_mime: pickMime()});
    up = new Uploader(err => { $('#upm').textContent = err ? 'Weak signal, still saving photos...' : (up.q.length ? `Saving photos... ${up.pct}%` : (photos.length ? 'Photos saved to the cloud.' : '')); });
    return story;
  };
  const addPhoto = async blob => {
    await ensureStory();
    const i = photos.length, path = `${story.family_id}/${story.id}/photo-${String(i).padStart(3, '0')}.jpg`;
    photos.push({blob, url: URL.createObjectURL(blob), path}); up.add(path, blob, 'image/jpeg'); drawThumbs();
  };
  const drawThumbs = () => { $('#thumbs').innerHTML = photos.map((p, i) => `<div style="background-image:url('${p.url}')"><span>${i + 1}</span></div>`).join(''); $('#next').disabled = !photos.length; };
  $('#lib').onchange = async e => { for (const f of e.target.files) { try { await addPhoto(await downscale(f)); } catch (err) { toast('One photo could not be read.'); } } e.target.value = ''; };
  $('#cam').onchange = async e => {
    const f = e.target.files[0]; e.target.value = ''; if (!f) return;
    $('#pick').hidden = true; const box = $('#scan'); box.hidden = false;
    const blob = await scanEditor(box, f);
    box.hidden = true; box.innerHTML = ''; $('#pick').hidden = false;
    if (blob) await addPhoto(blob);
  };
  $('#next').onclick = () => talk();

  let stream, rec, timer;
  cleanup.push(() => { clearInterval(timer); stopStream(stream); keepAwake(false); leaveGuard = false; });
  async function talk() {
    $('#pick').hidden = true; const box = $('#talk'); box.hidden = false;
    let idx = 0; const marks = [];
    box.innerHTML = `
      <div class="slidestage"><img class="ph" id="ph" src="${photos[0].url}" alt=""><div class="slidecount" id="sc">1 of ${photos.length}</div><div class="bubble mirror"><video id="pv" playsinline muted autoplay></video></div><div class="recdot" id="dot" hidden><i></i><span id="clock">0:00</span></div></div>
      <p class="muted small center" id="hint">Look at the photo and tell what is happening, who is there and what you remember.</p>
      <button class="btn big" id="go">&#9679;&nbsp; Start talking</button>
      <div class="row" id="ctl" hidden><button class="btn big grow" id="nx">Next photo &#8594;</button></div>
      <p class="small muted center" id="upmsg"></p>`;
    $('#go').onclick = async () => {
      $('#go').disabled = true;
      try { stream = await getCamera(); } catch (e) { $('#go').disabled = false; return toast(cameraError(e), 7000); }
      const pv = $('#pv'); pv.srcObject = stream; pv.play().catch(() => {});
      up.onChange = err => { $('#upmsg').textContent = err ? 'Weak signal, still saving...' : ''; };
      rec = new StoryRecorder(`${story.family_id}/${story.id}`, up, story.mime || pickMime());
      rec.mime = pickMime(); rec.start(stream); leaveGuard = true; keepAwake(true);
      marks.push({photo: photos[0].path, at: 0});
      $('#go').hidden = true; $('#ctl').hidden = false; $('#dot').hidden = false;
      timer = setInterval(() => $('#clock').textContent = fmtTime(rec.seconds), 500);
      updateBtn();
    };
    const updateBtn = () => { $('#nx').innerHTML = idx === photos.length - 1 ? '&#9632;&nbsp; I\'m done' : 'Next photo &#8594;'; $('#nx').classList.toggle('dark', idx === photos.length - 1); };
    $('#nx') && ($('#nx').onclick = async () => {
      if (idx < photos.length - 1) {
        idx++; $('#ph').src = photos[idx].url; $('#sc').textContent = `${idx + 1} of ${photos.length}`;
        marks.push({photo: photos[idx].path, at: Math.round(rec.seconds * 10) / 10}); updateBtn(); return;
      }
      $('#nx').disabled = true; clearInterval(timer); const secs = rec.seconds; await rec.stop(); stopStream(stream); keepAwake(false);
      box.hidden = true; const post = $('#post'); post.hidden = false;
      post.innerHTML = `<h2>Saving...</h2><div class="bar"><i id="pb"></i></div><p class="muted small" id="pct">Please keep this page open for a moment.</p>`;
      up.onChange = err => { $('#pb').style.width = up.pct + '%'; $('#pct').textContent = err ? 'Weak signal. Still trying...' : up.pct + '% saved'; };
      up.onChange(); await up.idle();
      await rpc('lw_finish_story', {p_token: S.token, p_story: story.id, p_parts: rec.parts, p_thumb: photos[0].path, p_slides: marks, p_duration: Math.round(secs), p_title: 'Photos and memories'});
      leaveGuard = false; await load(S.token, true);
      const ab = person(about);
      post.innerHTML = `<div style="font-size:54px">&#127881;</div><h1>Saved!</h1><p>${about === S.data.me.id ? 'You will see the finished video first.' : esc(ab.name) + ' will see it first and can say if anything needs fixing.'}</p><div class="stack"><a class="btn" href="#/s/${S.token}/${story.id}">Watch it now</a><a class="btn ghost" href="#/slides/${S.token}" onclick="setTimeout(route,0)">Add more photos</a></div>`;
    });
  }
}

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
  if (!s.parts || !s.parts.length) return null;
  if (s.parts.length === 1) return pub(s.parts[0]);
  const blobs = await Promise.all(s.parts.map(p => fetch(pub(p)).then(r => { if (!r.ok) throw new Error('missing piece'); return r.blob(); })));
  const url = URL.createObjectURL(new Blob(blobs, {type: baseMime(s.mime)})); cleanup.push(() => URL.revokeObjectURL(url)); return url;
}
async function viewStory(id) {
  tabs('theater');
  const s = S.data.stories.find(x => x.id === id);
  if (!s) { app().innerHTML = `<div class="card center"><p>This story isn't shared yet, or it was removed.</p><a class="btn" href="#/h/${S.token}">Back to stories</a></div>`; return; }
  const about = person(s.about_id), by = person(s.by_id), me = S.data.me;
  const canReview = s.status !== 'approved' && (me.id === s.about_id || me.role === 'organizer');
  app().innerHTML = `
    <p><a href="#/h/${S.token}">&#8592; All stories</a></p>
    <div id="player" class="player"><p class="muted center">Loading video...</p></div>
    <h1 style="margin-top:12px">${esc(s.title || s.prompt || 'A story')}</h1>
    <p class="muted" style="margin-top:0">${esc(about.name)}${by.id !== about.id ? ' &middot; added by ' + esc(by.name) : ''} &middot; ${fmtDate(s.created_at)} ${s.status !== 'approved' ? `<span class="badge ${s.status}">${s.status === 'review' ? 'Waiting for ' + esc(about.name.split(' ')[0]) + "'s OK" : 'Changes asked'}</span>` : ''}</p>
    ${s.status !== 'approved' ? `<p class="small muted">This is the raw recording. In the full version, an edited video with paintings, captions and music shows here for ${esc(about.name.split(' ')[0])} to check first.</p>` : ''}
    ${canReview ? `<div class="card stack" id="rv"><h3>${me.id === s.about_id ? 'Does this look right to you?' : 'Storyteller review'}</h3>
       <button class="btn big ok" id="okb">&#10003;&nbsp; Looks good, share with family</button>
       <button class="btn ghost" id="chg">Something's not right</button>
       <div id="chgbox" hidden class="stack"><label>Tell us what to fix</label><textarea id="chgt" rows="3" placeholder="For example: It was 1962, not 1965. Please leave out the part about..."></textarea>
         <div class="row"><button class="btn ghost small" id="vn">&#127908; Record a voice note</button><span class="small muted" id="vnm"></span></div>
         <button class="btn dark" id="send">Send to Legacy Works</button></div></div>` : ''}
    <div class="card"><h3>Family notes</h3><div id="cm">${(s.comments || []).map(c => `<div class="cmt"><b>${esc(person(c.person_id).name)}</b> <span class="muted small">${fmtDate(c.created_at)}${c.kind === 'approved' ? ' &middot; approved it' : c.kind === 'changes' ? ' &middot; asked for changes' : ''}</span><br>${esc(c.body || '')}${c.audio ? `<br><audio controls preload="none" src="${pub(c.audio.path)}"></audio>` : ''}</div>`).join('') || '<p class="muted small">No notes yet.</p>'}</div>
      <div class="row" style="margin-top:8px"><input id="ct" class="grow" placeholder="Add a kind note or a memory"><button class="btn small" id="cs">Post</button></div></div>`;
  // player
  const box = $('#player');
  try {
    const src = await partsSrc(s);
    if (!src) { box.innerHTML = '<p class="muted center">No video in this story.</p>'; }
    else if (s.kind === 'slides' && Array.isArray(s.slides) && s.slides.length) {
      box.innerHTML = `<div class="slidestage"><img class="ph kb" id="pa" alt=""><img class="ph kb" id="pb2" alt="" style="opacity:0"><div class="bubble"><video id="tv" playsinline preload="auto"></video></div><div class="play" id="pl" style="position:absolute;inset:0;display:grid;place-items:center;cursor:pointer"><span style="width:72px;height:72px;border-radius:50%;background:#fffd;color:#8a3b1f;display:grid;place-items:center;font-size:28px;padding-left:5px">&#9654;</span></div></div><p class="small muted center">Tap the picture to play or pause.</p>`;
      const v = $('#tv'), a = $('#pa'), b = $('#pb2'); v.src = src; let cur = -1, front = a;
      const show = i => { if (i === cur) return; cur = i; const back = front === a ? b : a; back.src = pub(s.slides[i].photo); back.style.opacity = 1; front.style.opacity = 0; front = back; };
      show(0);
      v.ontimeupdate = () => { let i = 0; s.slides.forEach((m, k) => { if (v.currentTime >= m.at) i = k; }); show(i); };
      const st = box.querySelector('.slidestage');
      st.onclick = () => { if (v.paused) { v.play(); $('#pl').style.display = 'none'; } else { v.pause(); $('#pl').style.display = 'grid'; } };
      v.onended = () => $('#pl').style.display = 'grid';
    } else {
      box.innerHTML = `<video controls playsinline preload="metadata" ${s.thumb ? `poster="${pub(s.thumb)}"` : ''} src="${src}"></video>`;
    }
  } catch (e) { box.innerHTML = `<p class="muted center">The video is still saving. Try again in a minute.</p>`; }
  // notes
  $('#cs').onclick = async () => { const t = $('#ct').value.trim(); if (!t) return; await rpc('lw_comment', {p_token: S.token, p_story: s.id, p_body: t}); toast('Posted'); await load(S.token, true); viewStory(id); };
  if (canReview) {
    $('#okb').onclick = async () => { await rpc('lw_review', {p_token: S.token, p_story: s.id, p_ok: true, p_body: null, p_audio: null}); toast('Shared with the family!'); await load(S.token, true); viewStory(id); };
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
      toast('Thank you! We will fix it and send it back.', 4000); await load(S.token, true); viewStory(id);
    };
  }
}

/* ---------- review list ---------- */
function viewReview() {
  tabs('review');
  const mine = waitingForMe();
  app().innerHTML = `<h1>Ready for your OK</h1><p class="muted" style="margin-top:0">Nobody in the family sees these until you say they look good. If something isn't right, just tell us.</p>
    ${mine.length ? `<div class="shelf">${mine.map(tileHtml).join('')}</div>` : '<div class="card center"><p>All caught up! Nothing is waiting for you.</p><a class="btn" href="#/record/' + S.token + '">Record a story</a></div>'}`;
  bindTiles();
}

/* ---------- people and invites ---------- */
function inviteText(p) {
  const fam = S.data.family.name;
  return p.role === 'storyteller'
    ? `Hi ${p.name.split(' ')[0]}! Tap this link to record a favorite story for ${fam}. One tap to open, one tap to start: ${linkFor(p.token, 'r')}`
    : `Hi ${p.name.split(' ')[0]}! Here is our family story page for ${fam}. You can watch stories and add photos: ${linkFor(p.token, 'h')}`;
}
function viewPeople() {
  tabs('people');
  const me = S.data.me, org = me.role === 'organizer';
  const roleName = r => r === 'organizer' ? 'Organizer' : r === 'storyteller' ? 'Storyteller' : 'Family';
  app().innerHTML = `<h1>${esc(S.data.family.name)}</h1>
    ${org ? `<div class="card small" style="background:#fff"><b>Your private link:</b> bookmark this page or save this link to come back.<br><code style="word-break:break-all">${esc(linkFor(S.token, 'h'))}</code></div>` : ''}
    ${S.data.people.map(p => `<div class="card"><div class="row"><span class="av">${esc(initials(p.name))}</span><div class="grow"><b>${esc(p.name)}</b>${p.id === me.id ? ' (you)' : ''}<br><span class="muted small">${roleName(p.role)} &middot; ${S.data.stories.filter(s => s.about_id === p.id).length} stories</span></div></div>
      ${p.token && p.id !== me.id ? `<div class="invite"><a class="btn small" href="sms:?&body=${encodeURIComponent(inviteText(p))}">Text invite</a><a class="btn small ghost" href="mailto:?subject=${encodeURIComponent('Your link for ' + S.data.family.name)}&body=${encodeURIComponent(inviteText(p))}">Email invite</a><button class="btn small ghost" data-copy="${esc(inviteText(p))}">Copy</button><a class="btn small ghost" href="${esc(linkFor(p.token, p.role === 'storyteller' ? 'r' : 'h'))}" target="_blank">Open as ${esc(p.name.split(' ')[0])}</a></div>` : ''}</div>`).join('')}
    <form class="card stack" id="add"><h3>Add someone</h3>
      <div><label>Name</label><input name="name" required maxlength="60" placeholder="Name"></div>
      <div><label>They are a...</label><select name="role"><option value="storyteller">Storyteller (gets a record-a-story link)</option><option value="family">Family member (watches and adds photos)</option></select></div>
      <button class="btn">Add and get their link</button>
      <p class="muted small">Unlimited family members. Each person gets their own private link, with no password to remember.</p></form>`;
  app().querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.copy); toast('Copied. Paste it in a text or email.'); } catch (e) { prompt('Copy this message:', b.dataset.copy); } });
  $('#add').onsubmit = async e => {
    e.preventDefault(); const f = new FormData(e.target);
    try { await rpc('lw_add_person', {p_token: S.token, p_name: f.get('name'), p_role: f.get('role')}); await load(S.token, true); viewPeople(); toast('Added. Now send them their invite.'); }
    catch (err) { toast(err.message); }
  };
}

route();
