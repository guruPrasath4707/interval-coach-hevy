// Distance from phone locations. No DOM or browser calls, so it can be tested.
const RADIUS = 6371008.8, rad = Math.PI / 180;
const MAX_ERROR = 30;  // metres of stated accuracy; worse fixes are ignored
const MAX_SPEED = 12;  // metres per second; faster than any distance runner, so a jump

export function metres(a, b) {
  const s = Math.sin(((b.lat - a.lat) * rad) / 2) ** 2
    + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(((b.lon - a.lon) * rad) / 2) ** 2;
  return 2 * RADIUS * Math.asin(Math.min(1, Math.sqrt(s)));
}

export const createTrack = () => ({ anchor: null, first: null, last: null, gap: 0, total: 0 });

// Fixes wander while a phone stands still. Distance is only banked once a fix is clearly
// away from the last banked one, so the wander does not add up.
export function addFix(track, fix) {
  if (!(fix.accuracy <= MAX_ERROR)) return track.total;
  if (!track.anchor) { track.anchor = track.last = fix; track.first ??= fix.time; return track.total; }
  const step = metres(track.anchor, fix), seconds = (fix.time - track.anchor.time) / 1000;
  if (seconds <= 0 || step / seconds > MAX_SPEED) return track.total;
  track.gap = Math.max(track.gap, fix.time - track.last.time);
  track.last = fix;
  if (step >= Math.max(5, fix.accuracy / 2)) {
    track.total += step; track.anchor = fix;
  }
  return track.total;
}

// After a pause, count from the next fix, so walking around during the pause is not included.
export function breakTrack(track) { track.anchor = null; }

// Usable only if fixes kept arriving. A long gap means part of the run was not seen.
export function reliable(track, start, now, limit = 15_000) {
  return track.total > 0 && track.first - start < limit && track.gap < limit && now - track.last.time < limit;
}
