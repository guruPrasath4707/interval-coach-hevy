import { getSession } from '../lib/session.js';

const API = 'https://api.hevyapp.com/v1';
const EXERCISES = { run: { title: 'Running', type: 'distance_duration' }, hold: { title: 'Plank', type: 'duration' } };
const int = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const iso = (ms) => new Date(ms).toISOString().replace(/\.\d+Z$/, 'Z');
const second = (time) => Math.floor(Date.parse(time) / 1000);
const fail = (status, message) => Object.assign(new Error(message), { status, shown: true });

function valid(s) {
  return !!s && (s.mode === 'run' ? int(s.distance, 50, 10000) && int(s.target, 10, 3600) : s.mode === 'hold' && int(s.hold, 5, 600))
    && int(s.rest, 0, 600)
    && Array.isArray(s.sets) && int(s.sets.length, 1, 30) && s.sets.every((n) => int(n, 1, 86400))
    && (s.distances === undefined || (s.mode === 'run' && Array.isArray(s.distances) && s.distances.length === s.sets.length
      && s.distances.every((m) => m === null || int(m, 1, 20000))))
    && int(s.start, 1, 1e13) && int(s.end, s.start + 1000, s.start + 86400_000);
}

// Say how each distance is known, so an estimate is never passed off as a measurement.
function source(s) {
  const n = s.distances?.filter((m) => m !== null).length ?? 0;
  if (!n) return 'Planned distance, not measured by GPS.';
  return n === s.sets.length ? 'Distance measured by phone GPS.' : `Distance measured by phone GPS for ${n} of ${s.sets.length} sets, planned for the rest.`;
}

export function toWorkout(s, templateId, isPrivate) {
  const run = s.mode === 'run';
  return { workout: {
    title: run ? `Run intervals: ${s.sets.length} x ${s.distance} m` : `Plank: ${s.sets.length} x ${s.hold} s`,
    description: (run ? `Target ${s.target} s per run, ${s.rest} s jog between. ${source(s)}` : `${s.rest} s rest between holds.`)
      + ' Logged with Interval Coach.',
    start_time: iso(s.start), end_time: iso(s.end), is_private: isPrivate,
    exercises: [{ exercise_template_id: templateId,
      sets: s.sets.map((seconds, i) => ({ type: 'normal', ...(run && { distance_meters: s.distances?.[i] ?? s.distance }), duration_seconds: seconds })) }],
  } };
}

async function hevy(access, path, body) {
  const res = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: 'Bearer ' + access, ...(body && { 'Content-Type': 'application/json' }) },
    body: body && JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });
  if (res.ok) return res;
  console.error('hevy request failed', path.split('?')[0], res.status);
  if (res.status === 401) throw fail(401, 'Your Hevy login has expired. Connect again, then save.');
  if (res.status === 429) throw fail(429, 'Hevy is busy. Wait a few minutes, then try again.');
  throw fail(502, 'Hevy did not accept the workout. Please try again.');
}

async function findTemplate(access, { title, type }) {
  for (let page = 1, pages = 1; page <= pages; page++) {
    const data = await (await hevy(access, `/exercise_templates?page=${page}&pageSize=100`)).json();
    const match = data.exercise_templates.find((t) => !t.is_custom && t.title === title && t.type === type);
    if (match) return match.id;
    pages = data.page_count;
  }
  console.error('exercise template not found', title);
  throw fail(502, `Could not find the ${title} exercise in Hevy.`);
}

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  res.setHeader('Cache-Control', 'no-store');
  try {
    let body;
    try { body = req.body; } catch { /* Vercel throws here on malformed JSON */ }
    const s = body?.session;
    if (!valid(s)) throw fail(400, 'This session cannot be saved.');
    const login = await getSession(req, res);
    if (!login) throw fail(401, 'Connect Hevy to save this session.');

    // Hevy has no duplicate protection, so after an unclear failure look for the earlier save first.
    if (body.retry) {
      const { workouts } = await (await hevy(login.access, '/workouts?page=1&pageSize=10')).json();
      if (workouts.some((w) => second(w.start_time) === second(iso(s.start)))) return res.status(200).json({ saved: true });
    }
    const id = await findTemplate(login.access, EXERCISES[s.mode]);
    await hevy(login.access, '/workouts', toWorkout(s, id, body.isPrivate !== false));
    res.status(200).json({ saved: true });
  } catch (e) {
    if (!e.shown) console.error('save failed', e.name);
    res.status(e.shown ? e.status : 502).json({ error: e.shown ? e.message : 'Could not reach Hevy. Please try again.' });
  }
}
