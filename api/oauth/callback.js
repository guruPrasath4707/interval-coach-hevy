import { cookie, sessionCookie, tokenRequest, REDIRECT_URI } from '../../lib/session.js';

export default async function handler(req, res) {
  const { code, state, error } = req.query;
  const clearState = cookie('state', '', 0);
  const fail = (why) => { res.setHeader('Set-Cookie', clearState); res.redirect(302, '/?error=' + why); };
  if (error) return fail('declined');
  if (!code || !state || state !== req.cookies.state) return fail('state');
  try {
    const session = await tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: REDIRECT_URI });
    res.setHeader('Set-Cookie', [clearState, sessionCookie(session)]);
    res.redirect(302, '/');
  } catch (e) {
    console.error('token exchange failed', e.status);
    fail('token');
  }
}
