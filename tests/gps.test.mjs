import assert from 'node:assert';
const G = await import('../gps.js');
const LAT = 13.03, perLon = G.metres({ lat: LAT, lon: 80 }, { lat: LAT, lon: 81 });
let seed = 7; const noise = (size) => { seed = (seed * 16807) % 2147483647; return (seed / 2147483647 - 0.5) * 2 * size; };
const at = (x, time, accuracy = 8, wobble = 0) => ({ lat: LAT + noise(wobble) / 111195, lon: 80.18 + (x + noise(wobble)) / perLon, accuracy, time });

assert.ok(Math.abs(perLon - 108_330) < 100);

// 800 m at 4 m/s with 2 m of wander
let t = G.createTrack(); for (let s = 0; s <= 200; s++) G.addFix(t, at(4 * s, s * 1000, 8, 2));
assert.ok(Math.abs(t.total - 800) < 30, String(t.total)); assert.ok(G.reliable(t, 0, 200_000));

// Ten minutes standing still adds nothing much
t = G.createTrack(); for (let s = 0; s < 600; s++) G.addFix(t, at(0, s * 1000, 12, 2.5));
assert.ok(t.total < 15, String(t.total));

// Poor fixes and jumps are ignored
t = G.createTrack(); G.addFix(t, at(0, 0)); G.addFix(t, at(500, 1000)); G.addFix(t, at(9, 2000, 80)); G.addFix(t, at(9, 3000));
assert.ok(Math.abs(t.total - 9) < 0.1);

// A lost signal, a late start or no signal at all is not a measured run
t = G.createTrack(); G.addFix(t, at(0, 0)); G.addFix(t, at(200, 60_000)); assert.equal(G.reliable(t, 0, 60_000), false);
t = G.createTrack(); G.addFix(t, at(0, 40_000)); G.addFix(t, at(20, 45_000)); assert.equal(G.reliable(t, 0, 45_000), false);
assert.equal(G.reliable(G.createTrack(), 0, 1000), false);
console.log('gps passed');

// Moving during a pause is not counted
t = G.createTrack(); G.addFix(t, at(0, 0)); G.addFix(t, at(20, 5000)); G.breakTrack(t);
G.addFix(t, at(120, 60_000)); G.addFix(t, at(140, 65_000));
assert.ok(Math.abs(t.total - 40) < 0.1); assert.ok(G.reliable(t, 0, 65_000));
console.log('gps pause passed');
