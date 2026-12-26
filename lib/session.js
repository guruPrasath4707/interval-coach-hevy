import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

export const REDIRECT_URI = 'https://interval-coach-hevy.vercel.app/api/oauth/callback';
const key = () => createHash('sha256').update('session:' + process.env.HEVY_CLIENT_SECRET).digest();

export function seal(data) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(JSON.stringify(data)), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function open(token) {
  try {
    const raw = Buffer.from(token, 'base64url');
    const d = createDecipheriv('aes-256-gcm', key(), raw.subarray(0, 12), { authTagLength: 16 });
    d.setAuthTag(raw.subarray(12, 28));
    return JSON.parse(Buffer.concat([d.update(raw.subarray(28)), d.final()]));
  } catch { return null; }
}

export const cookie = (name, value, maxAge) =>
  `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
export const sessionCookie = (s) => cookie('session', seal(s), 60 * 60 * 24 * 30);

export async function tokenRequest(params) {
  const res = await fetch('https://hevy.com/api/token', {
    method: 'POST',
    body: new URLSearchParams({
      ...params,
      client_id: process.env.HEVY_CLIENT_ID,
      client_secret: process.env.HEVY_CLIENT_SECRET,
    }),
  });
  if (!res.ok) throw Object.assign(new Error('token request failed'), { status: res.status });
  const t = await res.json();
  return { access: t.access_token, refresh: t.refresh_token, expires: Date.now() + t.expires_in * 1000, username: t.username };
}

// Returns a usable session, or null. Refresh tokens work once, so the new one is saved at once.
export async function getSession(req, res) {
  let s = open(req.cookies.session || '');
  if (!s) return null;
  if (Date.now() > s.expires - 60_000) {
    try {
      const t = await tokenRequest({ grant_type: 'refresh_token', refresh_token: s.refresh });
      s = { ...t, username: s.username };
      res.setHeader('Set-Cookie', sessionCookie(s));
    } catch (e) {
      if (e.status === 400 || e.status === 401) res.setHeader('Set-Cookie', cookie('session', '', 0));
      return null;
    }
  }
  return s;
}
