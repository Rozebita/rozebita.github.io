// FANTASIA STUDIO — admin authentication
// There is no server or member system in this project yet. Two providers:
//   'local'  (current): one admin passcode, stored as a salted SHA-256 hash in THIS browser.
//            Protects the admin screens in this browser only. It is NOT real security — page
//            files are public and anyone can read them. Use only until the server is connected.
//   'server' (launch):  replace the endpoints below. The server must issue an HttpOnly session
//            cookie and verify it on every admin request (page + data API). Admin role is granted
//            per account on the server only — never by this file.
(function () {
  const PROVIDER = 'local';
  const HASH_KEY = 'fantasia.auth.v1';          // { salt, hash }
  const SESSION_KEY = 'fantasia.admin.session'; // sessionStorage: { exp }
  const SESSION_MS = 2 * 60 * 60 * 1000;        // 2h, cleared when the tab/browser closes
  // Password reset (local): identity is proven with a one-time RECOVERY CODE shown only to the
  // admin (at setup, or re-issued while logged in). Only its salted hash is stored. Using it
  // rotates it. 5 wrong codes → locked for 15 minutes. With 'server', reset goes through
  // /api/admin/reset (e.g. emailed one-time link to the registered admin address).
  const RECOVERY_KEY = 'fantasia.auth.recovery.v1'; // { salt, hash }
  const LOCK_KEY = 'fantasia.auth.lock.v1';         // { fails, until }
  const MIN_LEN = 8;
  // DEVELOPMENT ONLY. Lets the person at this browser clear the admin credentials when the
  // password AND recovery code are lost (e.g. password set before recovery codes existed, or
  // storage cleared / different browser). Clears ONLY the keys below — never purchases, works,
  // episodes, videos or collection data. MUST be false before launch (server provider ignores it).
  const ALLOW_DEV_RESET = true;
  const AUTH_KEYS = ['fantasia.auth.v1', 'fantasia.auth.recovery.v1', 'fantasia.auth.lock.v1'];

  const enc = s => new TextEncoder().encode(s);
  const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
  const sha = async s => hex(await crypto.subtle.digest('SHA-256', enc(s)));
  const readJSON = (store, k) => { try { return JSON.parse(store.getItem(k) || 'null'); } catch (e) { return null; } };
  const ALPH = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const newCode = () => { const b = crypto.getRandomValues(new Uint8Array(16)); let s = ''; b.forEach((x, i) => { s += ALPH[x % 32]; if (i % 4 === 3 && i < 15) s += '-'; }); return s; };
  const normCode = c => String(c || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  const storeHash = async (key, secret) => { const salt = hex(crypto.getRandomValues(new Uint8Array(16))); localStorage.setItem(key, JSON.stringify({ salt, hash: await sha(salt + ':' + secret) })); };
  const issueRecovery = async () => { const code = newCode(); await storeHash(RECOVERY_KEY, normCode(code)); return code; };

  const providers = {
    local: {
      needsSetup() { const v = readJSON(localStorage, HASH_KEY); return !(v && v.hash); },
      async setup(passcode) {
        if (!providers.local.needsSetup()) return { ok: false, error: 'already-set' };
        if (String(passcode).length < MIN_LEN) return { ok: false, error: 'too-short' };
        await storeHash(HASH_KEY, passcode);
        const recoveryCode = await issueRecovery();
        const r = await providers.local.login(passcode);
        return { ...r, recoveryCode };
      },
      hasRecovery() { const v = readJSON(localStorage, RECOVERY_KEY); return !!(v && v.hash); },
      lockedUntil() { const l = readJSON(localStorage, LOCK_KEY); return l && l.until > Date.now() ? l.until : 0; },
      async reset(code, newPass) {
        if (providers.local.needsSetup()) return { ok: false, error: 'not-set' };
        if (providers.local.lockedUntil()) return { ok: false, error: 'locked' };
        if (String(newPass).length < MIN_LEN) return { ok: false, error: 'too-short' };
        const rv = readJSON(localStorage, RECOVERY_KEY);
        if (!rv || !rv.hash) return { ok: false, error: 'no-recovery' };
        if ((await sha(rv.salt + ':' + normCode(code))) !== rv.hash) {
          const l = readJSON(localStorage, LOCK_KEY) || { fails: 0 };
          const fails = (l.fails || 0) + 1;
          localStorage.setItem(LOCK_KEY, JSON.stringify(fails >= 5 ? { fails: 0, until: Date.now() + 15 * 60 * 1000 } : { fails, until: 0 }));
          return { ok: false, error: fails >= 5 ? 'locked' : 'invalid-code' };
        }
        localStorage.removeItem(LOCK_KEY);
        await storeHash(HASH_KEY, newPass);          // only the passcode hash changes; no other data touched
        const recoveryCode = await issueRecovery();  // used code is invalidated
        sessionStorage.removeItem(SESSION_KEY);
        const r = await providers.local.login(newPass);
        return { ...r, recoveryCode };
      },
      async reissueRecovery() { if (!(await providers.local.check())) return { ok: false, error: 'auth' }; return { ok: true, recoveryCode: await issueRecovery() }; },
      devResetAllowed() { return ALLOW_DEV_RESET; },
      async devReset() {
        if (!ALLOW_DEV_RESET) return { ok: false, error: 'unsupported' };
        AUTH_KEYS.forEach(k => localStorage.removeItem(k));
        sessionStorage.removeItem(SESSION_KEY);
        return { ok: true };
      },
      async login(passcode) {
        const v = readJSON(localStorage, HASH_KEY);
        if (!v || !v.hash) return { ok: false, error: 'not-set' };
        if ((await sha(v.salt + ':' + passcode)) !== v.hash) return { ok: false, error: 'invalid' };
        sessionStorage.setItem(SESSION_KEY, JSON.stringify({ exp: Date.now() + SESSION_MS }));
        return { ok: true };
      },
      async check() { const s = readJSON(sessionStorage, SESSION_KEY); return !!(s && s.exp > Date.now()); },
      async logout() { sessionStorage.removeItem(SESSION_KEY); }
    },
    server: {
      needsSetup() { return false; },
      async setup() { return { ok: false, error: 'unsupported' }; },
      hasRecovery() { return true; },
      lockedUntil() { return 0; },
      async reset() { return { ok: false, error: 'unsupported' }; }, // POST /api/admin/reset → emailed one-time link
      async reissueRecovery() { return { ok: false, error: 'unsupported' }; },
      devResetAllowed() { return false; },
      async devReset() { return { ok: false, error: 'unsupported' }; },
      async login(id, password) {
        const r = await fetch('/api/admin/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id, password }) });
        return r.ok ? { ok: true } : { ok: false, error: 'invalid' };
      },
      async check() { try { const r = await fetch('/api/admin/session', { credentials: 'include' }); return r.ok; } catch (e) { return false; } },
      async logout() { await fetch('/api/admin/logout', { method: 'POST', credentials: 'include' }); }
    }
  };

  const p = providers[PROVIDER];
  window.FantasiaAuth = {
    provider: PROVIDER,
    needsSetup: () => p.needsSetup(),
    setup: pw => p.setup(pw),
    login: (a, b) => p.login(a, b),
    check: () => p.check(),
    hasRecovery: () => p.hasRecovery(),
    lockedUntil: () => p.lockedUntil(),
    reset: (code, pw) => p.reset(code, pw),
    reissueRecovery: () => p.reissueRecovery(),
    devResetAllowed: () => p.devResetAllowed(),
    devReset: () => p.devReset(),
    MIN_LEN,
    logout: async () => { await p.logout(); },
    LOGIN_PAGE: '관리자로그인.dc.html',
    ADMIN_PAGE: 'AdminDashboard.dc.html'
  };
})();
