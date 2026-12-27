import { getSession } from '../lib/session.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const s = await getSession(req, res);
  if (!s) return res.status(200).json({ connected: false });
  // A slow or unreachable Hevy must not look like a lost login.
  const apiOk = await fetch('https://api.hevyapp.com/v1/exercise_templates?page=1&pageSize=1', {
    headers: { Authorization: 'Bearer ' + s.access },
    signal: AbortSignal.timeout(5000),
  }).then((r) => r.ok, () => false);
  res.status(200).json({ connected: true, username: s.username, apiOk });
}
