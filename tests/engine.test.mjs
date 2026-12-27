import assert from 'node:assert';
const E = await import('../engine.js');
let w = E.createWorkout({mode:'run',sets:2,distance:800,target:20,hold:30,rest:12}, 0), t=0, said=[];
const run = (s) => { for (let i=0;i<s*5;i++){ t+=200; said.push(...E.tick(w,t).speech); } };
run(5); assert.equal(w.phase,'work'); assert.equal(w.set,1);
run(25); assert.equal(w.phase,'work'); assert.ok(said.some(x=>x.startsWith('Halfway'))); assert.ok(said.includes('Target time passed. Keep going'));
E.finishRun(w,t); assert.equal(w.phase,'rest'); assert.equal(w.results[0].seconds,25);
run(5); E.togglePause(w,t); run(60); E.togglePause(w,t); assert.equal(w.phase,'rest');
run(7); assert.equal(w.phase,'work'); assert.equal(w.set,2);
run(2); E.finishRun(w,t); assert.equal(w.phase,'done');
w = E.createWorkout({mode:'hold',sets:1,distance:0,target:0,hold:30,rest:0}, t); said=[]; run(36);
assert.equal(w.phase,'done'); assert.ok(said.includes('10') && said.includes('1') && said.includes('20'));
console.log('all passed');


// Session summary used for saving
t = 1_000_000; w = E.createWorkout({mode:'run',sets:3,distance:400,target:60,hold:30,rest:10}, t);
assert.equal(E.summary(w), null);
run(5); E.finishRun(w,t); assert.equal(w.phase,'work'); // a double tap must not log an empty run
run(70); E.finishRun(w,t); const firstEnd = t; run(3);
assert.deepEqual(E.summary(w), {mode:'run',sets:[70],distance:400,target:60,rest:10,start:1_000_000,end:firstEnd});
// A phone that sleeps through a hold must not log extra time
w = E.createWorkout({mode:'hold',sets:1,distance:800,target:240,hold:30,rest:0}, 0); E.tick(w,5000); E.tick(w,95000);
assert.deepEqual(E.summary(w), {mode:'hold',sets:[30],hold:30,rest:0,start:0,end:35000});
console.log('summary passed');
// Plan line
assert.equal(E.describe({mode:'run',sets:4,distance:800,target:240,hold:30,rest:90}), '5:00 per km. About 21 min in all.');
assert.equal(E.describe({mode:'hold',sets:2,distance:800,target:240,hold:30,rest:20}), 'About 80 s in all.');
assert.equal(E.describe({mode:'run',sets:4,distance:0,target:240,hold:30,rest:90}), '');
console.log('plan passed');
// Skipping rest starts the next set, and does nothing during a set or a pause
w = E.createWorkout({mode:'hold',sets:2,hold:10,rest:60}, 0); E.tick(w,5000); E.skipRest(w,6000); assert.equal(w.set,1);
E.tick(w,15000); assert.equal(w.phase,'rest'); E.togglePause(w,16000); E.skipRest(w,16000); assert.equal(w.phase,'rest');
E.togglePause(w,17000); E.skipRest(w,18000); assert.equal(w.phase,'work'); assert.equal(w.set,2);
console.log('skip passed');
const cfg = {mode:'run',target:240};
assert.equal(E.describeSet({set:1,seconds:238},cfg), 'Set 1: 3:58, 0:02 faster');
assert.equal(E.describeSet({set:2,seconds:305},cfg), 'Set 2: 5:05, 1:05 slower');
assert.equal(E.describeSet({set:3,seconds:240},cfg), 'Set 3: 4:00, on target');
assert.equal(E.describeSet({set:1,seconds:30},{mode:'hold'}), 'Set 1: 0:30');
console.log('set list passed');
// A measured distance is kept with its set
w = E.createWorkout({mode:'run',sets:2,distance:400,target:60,rest:0}, 0); E.tick(w,5000);
E.finishRun(w,95_000,403.6); E.finishRun(w,195_000,0);
assert.deepEqual(w.results, [{set:1,seconds:90,distance:404},{set:2,seconds:100}]);
console.log('measured set passed');
assert.deepEqual(E.summary(w).distances, [404, null]);
console.log('measured summary passed');
