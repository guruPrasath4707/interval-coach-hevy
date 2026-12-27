// Timer logic only: no DOM, so it can be tested. All times are in milliseconds.
const say = (s) => (s >= 60 ? `${Math.floor(s / 60)} minutes ${s % 60 ? (s % 60) + ' seconds' : ''}` : `${s} seconds`).trim();

export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// One line under the form: the pace a run target means, and how long the session takes.
export function describe({ mode, sets, distance, target, hold, rest }) {
  const total = sets * (mode === 'run' ? target : hold) + (sets - 1) * rest;
  if (!(total > 0) || (mode === 'run' && !(distance > 0))) return '';
  const length = total < 90 ? `${total} s` : `${Math.round(total / 60)} min`;
  return mode === 'run' ? `${clock(Math.round((target / distance) * 1000))} per km. About ${length} in all.` : `About ${length} in all.`;
}

// A set as shown in the list, with runs compared to the target.
export function describeSet({ set, seconds }, { mode, target }) {
  const off = seconds - target;
  const note = mode !== 'run' ? '' : off === 0 ? ', on target' : `, ${clock(Math.abs(off))} ${off < 0 ? 'faster' : 'slower'}`;
  return `Set ${set}: ${clock(seconds)}${note}`;
}

export function createWorkout(cfg, now) {
  const w = { cfg, set: 0, results: [], pausedAt: null, out: [], startedAt: now, endedAt: null };
  start(w, 'ready', now);
  return w;
}

function start(w, phase, now) {
  const { mode, sets, distance, target, hold, rest } = w.cfg;
  w.phase = phase; w.start = now; w.last = null;
  if (phase === 'ready') { w.length = 5; w.out.push('Get ready'); }
  if (phase === 'work') {
    w.set += 1;
    w.length = mode === 'hold' ? hold : target;
    w.out.push(mode === 'hold' ? `Set ${w.set} of ${sets}. Hold for ${say(hold)}. Go`
      : `Set ${w.set} of ${sets}. Run ${distance} metres in ${say(target)}. Go`);
  }
  if (phase === 'rest') { w.length = rest; w.out.push(`${mode === 'hold' ? 'Rest' : 'Jog'} for ${say(rest)}`); }
  if (phase === 'done') { w.length = 0; w.out.push('Workout complete. Well done'); }
}

function finishWork(w, now, distance) {
  // A hold ends itself, so time beyond its length only means the phone was asleep.
  const ms = w.cfg.mode === 'hold' ? Math.min(now - w.start, w.length * 1000) : now - w.start;
  w.results.push({ set: w.set, seconds: Math.round(ms / 1000), ...(distance > 0 && { distance: Math.round(distance) }) });
  w.endedAt = w.start + ms;
  start(w, w.set >= w.cfg.sets ? 'done' : w.cfg.rest > 0 ? 'rest' : 'work', now);
}

// Called when the runner taps, or when GPS sees the distance is done (with the measured metres). The first second is ignored, so a double tap logs nothing.
export function finishRun(w, now, distance) {
  if (w.phase === 'work' && w.cfg.mode === 'run' && w.pausedAt === null && now - w.start >= 1000) finishWork(w, now, distance);
}

export function skipRest(w, now) {
  if ((w.phase === 'rest' || w.phase === 'ready') && w.pausedAt === null) start(w, 'work', now);
}

// The completed sets in the form api/save.js expects, or null if there are none yet.
export function summary(w) {
  if (!w.results.length) return null;
  const { mode, distance, target, hold, rest } = w.cfg;
  const distances = w.results.some((r) => r.distance) && { distances: w.results.map((r) => r.distance ?? null) };
  return { mode, sets: w.results.map((r) => r.seconds), ...(mode === 'run' ? { distance, target, ...distances } : { hold }), rest, start: w.startedAt, end: w.endedAt };
}

export function togglePause(w, now) {
  if (w.pausedAt === null) w.pausedAt = now;
  else { w.start += now - w.pausedAt; w.pausedAt = null; }
}

export function tick(w, now) {
  if (w.phase === 'done' || w.pausedAt !== null) return view(w, now);
  const elapsed = Math.floor((now - w.start) / 1000);
  const left = w.length - elapsed;
  const isRun = w.phase === 'work' && w.cfg.mode === 'run';
  if (!isRun && left <= 0) {
    if (w.phase === 'work') finishWork(w, now);
    else start(w, 'work', now);
  } else if (elapsed !== w.last && elapsed > 0) {
    w.last = elapsed;
    if (isRun) {
      if (left === Math.floor(w.length / 2)) w.out.push(`Halfway. ${say(left)} left`);
      else if (left === 10) w.out.push('10 seconds to target');
      else if (left === 0) w.out.push('Target time passed. Keep going');
    } else if (left <= 10) w.out.push(String(left));
    else if (left % 10 === 0) w.out.push(`${left}`);
  }
  return view(w, now);
}

function view(w, now) {
  const elapsed = Math.floor(((w.pausedAt ?? now) - w.start) / 1000);
  const counting = w.phase === 'work' && w.cfg.mode === 'run';
  return {
    phase: w.phase, set: w.set, sets: w.cfg.sets, paused: w.pausedAt !== null,
    seconds: w.phase === 'done' ? 0 : counting ? elapsed : Math.max(0, w.length - elapsed),
    speech: w.out.splice(0),
  };
}
