import { cookie } from '../lib/session.js';

export default function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).end();
  res.setHeader('Set-Cookie', cookie('session', '', 0));
  res.redirect(303, '/');
}
