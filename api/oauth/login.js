import { randomBytes } from 'node:crypto';
import { REDIRECT_URI, cookie } from '../../lib/session.js';

export default function handler(req, res) {
  const state = randomBytes(16).toString('hex');
  const url = new URL('https://hevy.com/oauth/authorize');
  url.search = new URLSearchParams({ client_id: process.env.HEVY_CLIENT_ID, redirect_uri: REDIRECT_URI, state });
  res.setHeader('Set-Cookie', cookie('state', state, 600));
  res.redirect(302, url.toString());
}
