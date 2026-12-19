/**
 * Passwords, sessions, access control and rate limits.
 */
const crypto = require('crypto');
const { promisify } = require('util');
const db = require('./db.js');

const scrypt = promisify(crypto.scrypt);
const isProduction = process.env.NODE_ENV === 'production';

/* ---------------------------------------------------------------- passwords
   scrypt is a deliberately slow, memory-hard hash: a stolen database can't
   be reversed into passwords at any useful speed. Each password gets its own
   random salt, so two people with the same password store different hashes. */
const SCRYPT = { N: 16384, r: 8, p: 1, keylen: 64 };

async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const hash = await scrypt(password.normalize('NFKC'), salt, SCRYPT.keylen, { N: SCRYPT.N, r: SCRYPT.r, p: SCRYPT.p });
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

async function verifyPassword(password, stored) {
  const [alg, N, r, p, saltB64, hashB64] = String(stored).split('$');
  if (alg !== 'scrypt') return false;
  const expected = Buffer.from(hashB64, 'base64');
  const actual = await scrypt(String(password).normalize('NFKC'), Buffer.from(saltB64, 'base64'), expected.length, {
    N: Number(N), r: Number(r), p: Number(p),
  });
  return crypto.timingSafeEqual(actual, expected);
}

// Checked against when the email doesn't exist, so a wrong email takes as long
// as a wrong password and response time can't reveal who has an account.
let dummyHash = null;
async function burnPasswordCheck(password) {
  if (!dummyHash) dummyHash = await hashPassword('not-a-real-password-' + crypto.randomUUID());
  await verifyPassword(password, dummyHash).catch(() => false);
}

/* ----------------------------------------------------------------- sessions
   The browser holds a random 256-bit token in an HttpOnly cookie: page
   scripts (including an injected one) cannot read it. The database stores
   only its SHA-256, so a database leak does not hand out live sessions. */
const SESSION_DAYS = 7;
const COOKIE = isProduction ? '__Host-mediscan_sid' : 'mediscan_sid';

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function cookieAttributes(maxAgeSeconds) {
  return [
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    isProduction ? 'Secure' : null,
    `Max-Age=${maxAgeSeconds}`,
  ].filter(Boolean).join('; ');
}

async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.query(
    'INSERT INTO sessions (token_hash, user_id, expires_at) VALUES ($1, $2, $3)',
    [sha256(token), userId, expires],
  );
  res.setHeader('Set-Cookie', `${COOKIE}=${token}; ${cookieAttributes(SESSION_DAYS * 86400)}`);
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > 0 && part.slice(0, i).trim() === name) return part.slice(i + 1).trim();
  }
  return null;
}

async function endSession(req, res) {
  const token = readCookie(req, COOKIE);
  if (token) await db.query('DELETE FROM sessions WHERE token_hash = $1', [sha256(token)]);
  res.setHeader('Set-Cookie', `${COOKIE}=; ${cookieAttributes(0)}`);
}

/** Attaches req.user (or null) from the session cookie. Never trusts the body. */
async function loadUser(req, res, next) {
  req.user = null;
  const token = readCookie(req, COOKIE);
  if (!token || token.length > 100) return next();
  try {
    const { rows } = await db.query(
      `SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id
        WHERE s.token_hash = $1 AND s.expires_at > now()`,
      [sha256(token)],
    );
    req.user = rows[0] || null;
    next();
  } catch (err) {
    next(err);
  }
}

function requireUser(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  next();
}

function requirePatient(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'patient') return res.status(403).json({ error: 'Only patient accounts can do this.' });
  next();
}

/** A doctor whose account an operator has approved. Pending doctors get nothing. */
function requireApprovedDoctor(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Please sign in.' });
  if (req.user.role !== 'doctor' || req.user.doctor_status !== 'approved') {
    return res.status(403).json({ error: 'Only verified doctors can do this.' });
  }
  next();
}

// Old sessions are removed now and then so the table doesn't grow forever.
setInterval(() => {
  db.query('DELETE FROM sessions WHERE expires_at < now()').catch(() => {});
}, 3600_000).unref();

/* -------------------------------------------------------------- rate limits
   In memory, which is right for one server instance. Keys are IPs or
   emails; the map is swept so it can't grow without bound. */
// Tests sign up dozens of accounts from one IP; they raise the ceilings with
// RATE_LIMIT_MULTIPLIER. Ignored in production, so it can't be switched off there.
const LIMIT_SCALE = isProduction ? 1 : Math.max(1, Number(process.env.RATE_LIMIT_MULTIPLIER) || 1);

function rateLimiter({ windowMs, max: baseMax, key = (req) => req.ip, message }) {
  const max = baseMax * LIMIT_SCALE;
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, list] of hits) {
      const kept = list.filter((t) => now - t < windowMs);
      if (kept.length) hits.set(k, kept); else hits.delete(k);
    }
  }, Math.min(windowMs, 60_000)).unref();

  const limiter = (req, res, next) => {
    const k = key(req);
    const now = Date.now();
    const list = (hits.get(k) || []).filter((t) => now - t < windowMs);
    if (list.length >= max) {
      res.setHeader('Retry-After', Math.ceil((windowMs - (now - list[0])) / 1000));
      return res.status(429).json({ error: message || 'Too many requests. Please wait a moment and try again.' });
    }
    list.push(now);
    hits.set(k, list);
    next();
  };
  limiter.reset = (k) => hits.delete(k);
  return limiter;
}

/* Failed sign-ins per email. After 5 wrong passwords that email is locked for
   15 minutes, whatever IP the attempts come from, so a password can't be
   guessed by spreading attempts across many machines. */
const LOCK_AFTER = 5;
const LOCK_MS = 15 * 60_000;
const failures = new Map(); // email -> { count, first, lockedUntil }

function loginLockedFor(email) {
  const f = failures.get(email);
  if (!f) return 0;
  const now = Date.now();
  if (f.lockedUntil && f.lockedUntil > now) return f.lockedUntil - now;
  if (now - f.first > LOCK_MS) failures.delete(email);
  return 0;
}
function recordLoginFailure(email) {
  const now = Date.now();
  const f = failures.get(email);
  if (!f || now - f.first > LOCK_MS) {
    failures.set(email, { count: 1, first: now, lockedUntil: 0 });
    return;
  }
  f.count += 1;
  if (f.count >= LOCK_AFTER) f.lockedUntil = now + LOCK_MS;
}
function clearLoginFailures(email) {
  failures.delete(email);
}
setInterval(() => {
  const now = Date.now();
  for (const [k, f] of failures) {
    if (now - f.first > LOCK_MS && (!f.lockedUntil || f.lockedUntil < now)) failures.delete(k);
  }
}, 60_000).unref();

/* -------------------------------------------------------------------- CSRF
   The session cookie is SameSite=Lax, and on top of that every request that
   changes something must (a) be JSON, which a plain HTML form on another
   site cannot send, and (b) come from this site's own origin. */
function csrfGuard(allowedOrigins) {
  return (req, res, next) => {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
    if (!req.is('application/json')) {
      return res.status(415).json({ error: 'Requests must be sent as JSON.' });
    }
    const origin = req.headers.origin;
    if (origin) {
      const own = `${req.protocol}://${req.headers.host}`;
      if (origin !== own && !allowedOrigins.includes(origin)) {
        return res.status(403).json({ error: 'Cross-site request refused.' });
      }
    }
    next();
  };
}

module.exports = {
  hashPassword,
  verifyPassword,
  burnPasswordCheck,
  startSession,
  endSession,
  loadUser,
  requireUser,
  requirePatient,
  requireApprovedDoctor,
  rateLimiter,
  loginLockedFor,
  recordLoginFailure,
  clearLoginFailures,
  csrfGuard,
};
