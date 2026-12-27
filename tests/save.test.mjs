process.env.HEVY_CLIENT_SECRET = 'test'; process.env.HEVY_CLIENT_ID = 'id';
import assert from 'node:assert';
const { seal } = await import('../lib/session.js');
const { default: save, toWorkout } = await import('../api/save.js');

const start = Date.parse('2026-12-26T06:00:00.450Z'), end = start + 900_000;
const runS = { mode: 'run', sets: [238, 241], distance: 800, target: 240, rest: 90, start, end };
const holdS = { mode: 'hold', sets: [30, 30], hold: 30, rest: 60, start, end };

// Body shape
let b = toWorkout(runS, 'RUN', true).workout;
assert.equal(b.title, 'Run intervals: 2 x 800 m');
assert.equal(b.start_time, '2026-12-26T06:00:00Z'); assert.equal(b.end_time, '2026-12-26T06:15:00Z');
assert.equal(b.is_private, true);
assert.deepEqual(b.exercises, [{ exercise_template_id: 'RUN', sets: [
  { type: 'normal', distance_meters: 800, duration_seconds: 238 }, { type: 'normal', distance_meters: 800, duration_seconds: 241 }] }]);
b = toWorkout(holdS, 'PLK', false).workout;
assert.equal(b.is_private, false);
assert.deepEqual(b.exercises[0].sets[0], { type: 'normal', duration_seconds: 30 });

// Fake Hevy: exercises on page 2, with a custom "Running" as a decoy on page 1
let calls, workouts, postStatus;
const reply = (status, data) => ({ ok: status < 300, status, json: async () => data });
const reset = () => { calls = []; workouts = []; postStatus = 201; };
globalThis.fetch = async (url, o = {}) => {
  const u = new URL(url); calls.push(`${o.method || 'GET'} ${u.pathname}`);
  if (u.pathname === '/api/token') return reply(400, {});
  assert.equal(o.headers.Authorization, 'Bearer A');
  if (u.pathname === '/v1/exercise_templates') return reply(200, { page_count: 2, exercise_templates: u.searchParams.get('page') === '1'
    ? [{ id: 'X', title: 'Running', type: 'distance_duration', is_custom: true }]
    : [{ id: 'RUN', title: 'Running', type: 'distance_duration', is_custom: false }, { id: 'PLK', title: 'Plank', type: 'duration', is_custom: false }] });
  if (o.method === 'POST') { if (postStatus === 201) workouts.push(JSON.parse(o.body).workout); return reply(postStatus, {}); }
  return reply(200, { workouts });
};
const good = seal({ access: 'A', refresh: 'R', expires: Date.now() + 3600_000, username: 'u' });
const call = async (body, session = good, method = 'POST') => {
  const r = { h: {}, setHeader(k, v) { r.h[k] = v; }, status(c) { r.code = c; return r; }, json(d) { r.body = d; return r; }, end() { return r; } };
  await save({ method, body, cookies: { session } }, r); return r;
};
const posts = () => calls.filter((c) => c === 'POST /v1/workouts').length;

reset(); let r = await call({ session: runS, isPrivate: true });
assert.equal(r.code, 200); assert.equal(workouts[0].exercises[0].exercise_template_id, 'RUN');
reset(); r = await call({ session: holdS }); assert.equal(workouts[0].exercises[0].exercise_template_id, 'PLK');
assert.equal(workouts[0].is_private, true); // private unless the user says otherwise

// A retry finds the earlier save and does not post again
reset(); workouts = [{ start_time: '2026-12-26T06:00:00+00:00' }];
r = await call({ session: runS, retry: true }); assert.equal(r.code, 200); assert.equal(posts(), 0);
reset(); r = await call({ session: runS, retry: true }); assert.equal(r.code, 200); assert.equal(posts(), 1);

// Bad input never reaches Hevy
for (const bad of [null, {}, { ...runS, sets: [] }, { ...runS, sets: [1.5] }, { ...runS, sets: ['9'] }, { ...runS, sets: Array(31).fill(9) },
  { ...runS, distance: 0 }, { ...runS, mode: 'x' }, { ...runS, end: start }, { ...runS, start: 'now' }, { ...runS, start: 1e300, end: 1e300 }, { ...holdS, hold: null }]) {
  reset(); r = await call({ session: bad }); assert.equal(r.code, 400, JSON.stringify(bad)); assert.equal(calls.length, 0);
}
reset(); r = await call(undefined); assert.equal(r.code, 400);
r = await call({}, good, 'GET'); assert.equal(r.code, 405);

// Login and Hevy failures
reset(); r = await call({ session: runS }, ''); assert.equal(r.code, 401);
reset(); r = await call({ session: runS }, seal({ refresh: 'old', expires: 0 })); assert.equal(r.code, 401); assert.equal(posts(), 0);
for (const [hevy, ours] of [[401, 401], [429, 429], [400, 502], [500, 502]]) {
  reset(); postStatus = hevy; r = await call({ session: runS }); assert.equal(r.code, ours); assert.ok(r.body.error);
}
console.log('all passed');

// Measured distances replace the plan only where they exist, and the note says so
b = toWorkout({ ...runS, distances: [806, null] }, 'RUN', true).workout;
assert.deepEqual(b.exercises[0].sets.map((x) => x.distance_meters), [806, 800]);
assert.ok(b.description.includes('GPS for 1 of 2 sets'));
assert.ok(toWorkout({ ...runS, distances: [806, 799] }, 'RUN', true).workout.description.includes('Distance measured by phone GPS.'));
assert.ok(toWorkout(runS, 'RUN', true).workout.description.includes('not measured by GPS'));
for (const distances of [[806], [806, 0], [806, 1.5], [806, '9'], 'x', null]) {
  reset(); r = await call({ session: { ...runS, distances } }); assert.equal(r.code, 400, JSON.stringify(distances)); assert.equal(calls.length, 0);
}
reset(); r = await call({ session: { ...holdS, distances: [1, 1] } }); assert.equal(r.code, 400);
console.log('measured save passed');
