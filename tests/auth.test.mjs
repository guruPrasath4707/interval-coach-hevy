process.env.HEVY_CLIENT_SECRET='test'; process.env.HEVY_CLIENT_ID='id';
import assert from 'node:assert';
const base = '..';
const s = await import(base + '/lib/session.js');
const cb = (await import(base + '/api/oauth/callback.js')).default;
const login = (await import(base + '/api/oauth/login.js')).default;
assert.deepEqual(s.open(s.seal({a:1})), {a:1});
assert.equal(s.open(s.seal({a:1}).slice(0,-3)+'abc'), null);
const mk = () => { const r={h:{},setHeader(k,v){r.h[k]=v},redirect(c,u){r.to=u}}; return r; };
let r = mk(); login({}, r); assert.ok(r.to.startsWith('https://hevy.com/oauth/authorize?client_id=id'));
r = mk(); await cb({query:{code:'x',state:'a'},cookies:{state:'b'}}, r); assert.equal(r.to,'/?error=state');
globalThis.fetch = async () => ({ok:true,json:async()=>({access_token:'A',refresh_token:'R',expires_in:3600,username:'u'})});
r = mk(); await cb({query:{code:'x',state:'a'},cookies:{state:'a'}}, r); assert.equal(r.to,'/');
const c = r.h['Set-Cookie'][1].split(';')[0].slice(8); assert.equal(s.open(c).username,'u');
r = mk(); const exp = s.seal({refresh:'old',expires:0,username:'u'});
const got = await s.getSession({cookies:{session:exp}}, r); assert.equal(got.refresh,'R'); assert.ok(r.h['Set-Cookie']);
console.log('all passed');

// Hevy being down must not hide that the user is connected
const me = (await import(base + '/api/me.js')).default;
globalThis.fetch = async () => { throw new Error('network down'); };
r = { h: {}, setHeader(k, v) { r.h[k] = v; }, status(c) { r.code = c; return r; }, json(d) { r.body = d; } };
await me({ cookies: { session: s.seal({ access: 'A', refresh: 'R', expires: Date.now() + 3600_000, username: 'u' }) } }, r);
assert.equal(r.code, 200); assert.deepEqual(r.body, { connected: true, username: 'u', apiOk: false });
console.log('connection check passed');
