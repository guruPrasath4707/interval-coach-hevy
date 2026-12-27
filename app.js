import { clock, createWorkout, describe, describeSet, finishRun, skipRest, summary, togglePause, tick } from './engine.js';
import { addFix, breakTrack, createTrack, reliable } from './gps.js';

const $ = (id) => document.getElementById(id);
let workout = null, phase = null, timer = null, lock = null, saving = false;
const speak = (text) => { if ('speechSynthesis' in window) { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(text)); } };
const keepAwake = async () => { try { lock = await navigator.wakeLock?.request('screen'); } catch {} };

const read = () => ({ mode: $('mode').value, ...Object.fromEntries(['sets', 'distance', 'target', 'hold', 'rest'].map((id) => [id, Number($(id).value)])) });
const showPlan = () => { $('plan').textContent = describe(read()); };
$('setup').addEventListener('input', showPlan);

$('mode').addEventListener('change', () => {
  const hold = $('mode').value === 'hold';
  document.querySelectorAll('.run').forEach((e) => (e.hidden = hold));
  document.querySelectorAll('.hold').forEach((e) => (e.hidden = !hold));
  showPlan();
});

// The last setup is filled in next time, so a regular session is one tap.
const fields = ['mode', 'sets', 'distance', 'target', 'hold', 'rest'];
function fill(values) {
  for (const id of fields) {
    if (values?.[id] === undefined) continue;
    const before = $(id).value;
    $(id).value = values[id];
    if (!$(id).checkValidity() || $(id).value === '') $(id).value = before;
  }
  $('mode').dispatchEvent(new Event('change'));
}
try { fill(JSON.parse(localStorage.getItem('setup'))); $('gps').checked = !!localStorage.getItem('gps'); } catch {}
showPlan();

// A run preset keeps the pace already in the form, because the right target depends on the runner.
$('presets').addEventListener('click', (e) => {
  if (!e.target.dataset.preset) return;
  const preset = JSON.parse(e.target.dataset.preset), { distance, target } = read();
  if (preset.mode === 'run' && distance > 0) preset.target = Math.round((target / distance) * preset.distance);
  fill(preset);
});

// Finished sessions stay on this device until they are saved or discarded.
let unsaved = [];
try { unsaved = JSON.parse(localStorage.getItem('unsaved')) || []; } catch {}
function store() { try { localStorage.setItem('unsaved', JSON.stringify(unsaved)); } catch {} }
function keepSession() {
  const s = summary(workout);
  if (!s) return;
  const i = unsaved.findIndex((x) => x.session.start === s.start);
  if (i < 0) unsaved.push({ session: s }); else unsaved[i].session = s;
  store();
}

async function showUnsaved(message = '') {
  const me = await window.connection;
  const busy = !$('live').hidden && workout?.phase !== 'done';
  $('save').hidden = busy || (!unsaved.length && !message);
  $('saveMessage').textContent = message || (me?.connected ? '' : me ? 'Connect Hevy below to save. Your session is kept on this device.' : 'Your session is kept on this device. Reload when you are online to save it.');
  $('privateRow').hidden = !unsaved.length || !me?.connected;
  $('unsaved').replaceChildren(...unsaved.map((item) => {
    const { session: s } = item, row = document.createElement('div'), text = document.createElement('p');
    text.textContent = `${s.mode === 'run' ? `Run: ${s.sets.length} x ${s.distance} m` : `Plank: ${s.sets.length} x ${s.hold} s`}, ${new Date(s.start).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}`;
    const button = (label, style, action) => {
      const b = document.createElement('button');
      b.className = 'btn wide' + style; b.textContent = label; b.disabled = saving; b.addEventListener('click', action);
      return b;
    };
    row.append(text);
    if (me?.connected) row.append(button(saving ? 'Saving...' : 'Save to Hevy', '', () => save(item)));
    row.append(button('Discard', ' alt', () => { if (confirm('Discard this session? It cannot be recovered.')) { remove(item); showUnsaved(); } }));
    return row;
  }));
}
function remove(item) { unsaved = unsaved.filter((x) => x !== item); store(); }

async function save(item) {
  if (saving) return;
  saving = true; showUnsaved('Saving...');
  const retry = !!item.tried;
  item.tried = true; store(); // If the answer never arrives, the next try checks Hevy for a copy first.
  let message;
  try {
    const r = await fetch('/api/save', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ session: item.session, isPrivate: $('private').checked, retry }) });
    const data = await r.json().catch(() => ({}));
    if (r.ok) { remove(item); message = 'Saved to Hevy. Find it in your workout history.'; }
    else message = data.error || 'Could not save. Please try again.';
    if (r.status === 401) { window.connection = Promise.resolve({ connected: false }); $('connect').hidden = false; $('disconnect').hidden = true; $('status').textContent = 'Not connected.'; }
  } catch { message = 'No connection. Your session is kept on this device, so you can try again later.'; }
  saving = false; showUnsaved(message);
}

// GPS is a help, never a requirement: without a good signal the runner taps, as before.
let watch = null, track = null, trackedSet = 0, gpsProblem = '';
function startGps() {
  track = null; trackedSet = 0; gpsProblem = '';
  if (workout.cfg.mode !== 'run' || !$('gps').checked) return;
  if (!navigator.geolocation) { gpsProblem = 'This browser has no GPS.'; return; }
  watch = navigator.geolocation.watchPosition(({ coords, timestamp }) => {
    gpsProblem = '';
    if (workout.phase !== 'work' || workout.pausedAt !== null || trackedSet !== workout.set) return;
    addFix(track, { lat: coords.latitude, lon: coords.longitude, accuracy: coords.accuracy, time: timestamp });
    if (track.total >= workout.cfg.distance && measured()) endRun();
  }, (e) => { gpsProblem = e.code === 1 ? 'Location is not allowed.' : 'No GPS signal.'; }, { enableHighAccuracy: true, maximumAge: 0, timeout: 20_000 });
}
function stopGps() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = null; }
const measured = () => (track && trackedSet === workout.set && reliable(track, workout.start, Date.now()) ? track.total : 0);
function endRun() { finishRun(workout, Date.now(), measured()); keepSession(); render(); }
function showGps(v) {
  const on = watch !== null || !!gpsProblem;
  $('gpsText').hidden = !on || v.phase !== 'work';
  if (!on) return;
  if (v.phase === 'work' && trackedSet !== v.set) { track = createTrack(); trackedSet = v.set; }
  const m = Math.round(track?.total || 0);
  $('gpsText').textContent = gpsProblem ? `${gpsProblem} Tap Finished run at the end.`
    : m < 20 ? 'Waiting for GPS...' : `${m} of ${workout.cfg.distance} m, ${clock(Math.round((v.seconds / m) * 1000))} per km`;
}

function render() {
  const before = workout.results.length;
  const v = tick(workout, Date.now());
  // Connecting or disconnecting reloads the page, which would end a live workout.
  $('account').hidden = v.phase !== 'done';
  if (workout.results.length !== before) keepSession();
  // A buzz marks each change for anyone with the sound off. iPhones do not support it.
  if (v.phase !== phase) { if (phase) navigator.vibrate?.(v.phase === 'work' ? [200, 100, 200] : 400); phase = v.phase; }
  if (v.speech.length) speak(v.speech.join('. '));
  const names = { ready: 'Get ready', work: workout.cfg.mode === 'run' ? 'Run' : 'Hold', rest: workout.cfg.mode === 'run' ? 'Jog' : 'Rest', done: 'Done' };
  $('phase').textContent = `${names[v.phase]}${v.set ? ` - set ${v.set} of ${v.sets}` : ''}${v.paused ? ' (paused)' : ''}`;
  $('clock').textContent = clock(v.seconds);
  $('lap').hidden = !(v.phase === 'work' && workout.cfg.mode === 'run');
  showGps(v);
  $('skip').hidden = v.phase !== 'rest' || v.paused;
  $('pause').hidden = v.phase === 'done';
  $('pause').textContent = v.paused ? 'Resume' : 'Pause';
  $('stop').textContent = v.phase === 'done' ? 'New workout' : 'Stop';
  if ($('results').childElementCount !== workout.results.length) {
    $('results').replaceChildren(...workout.results.map((r) => Object.assign(document.createElement('li'), { textContent: describeSet(r, workout.cfg) })));
  }
  if (v.phase === 'done') { clearInterval(timer); stopGps(); lock?.release(); showUnsaved(); }
}

$('setup').addEventListener('submit', (e) => {
  e.preventDefault();
  try { localStorage.setItem('gps', $('gps').checked ? '1' : ''); localStorage.setItem('setup', JSON.stringify(Object.fromEntries(fields.map((id) => [id, $(id).value])))); } catch {}
  workout = createWorkout(read(), Date.now());
  phase = null;
  $('setup').hidden = true; $('live').hidden = false; $('save').hidden = true;
  startGps(); keepAwake(); render();
  timer = setInterval(render, 200);
});
$('lap').addEventListener('click', endRun);
$('skip').addEventListener('click', () => { skipRest(workout, Date.now()); render(); });
$('pause').addEventListener('click', () => { togglePause(workout, Date.now()); if (track) breakTrack(track); render(); });
$('stop').addEventListener('click', () => {
  if (workout.phase !== 'done') {
    // Pause first, so the clock is right if the answer is no.
    const running = workout.pausedAt === null;
    if (running) togglePause(workout, Date.now());
    if (!confirm('Stop this workout? Completed sets are kept.')) { if (running) togglePause(workout, Date.now()); return render(); }
  }
  clearInterval(timer); stopGps(); lock?.release(); window.speechSynthesis?.cancel();
  $('live').hidden = true; $('setup').hidden = $('account').hidden = false; showUnsaved();
});
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !$('live').hidden) keepAwake(); });
showUnsaved();
navigator.serviceWorker?.register('/sw.js').catch(() => {});
