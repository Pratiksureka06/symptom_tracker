/**
 * Database access.
 *
 * Production: Postgres via DATABASE_URL (Neon, Supabase or any Postgres).
 * Local development without DATABASE_URL: PGlite, a real Postgres compiled to
 * WebAssembly, stored in backend/.data/. The same SQL runs on both.
 *
 * Every query in this codebase goes through query(text, params) with $1, $2
 * placeholders. Never build SQL by concatenating user input: the placeholders
 * are what makes SQL injection impossible.
 */
const path = require('path');

const isProduction = process.env.NODE_ENV === 'production';

let client = null; // { query(text, params) => { rows }, close() }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id               UUID PRIMARY KEY,
  email            TEXT NOT NULL UNIQUE,
  password_hash    TEXT NOT NULL,
  role             TEXT NOT NULL CHECK (role IN ('patient', 'doctor')),
  name             TEXT NOT NULL,
  created_at       TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- patient profile
  age                 INTEGER,
  gender              TEXT,
  existing_conditions JSONB NOT NULL DEFAULT '[]'::jsonb,
  emergency_contact   TEXT,

  -- doctor profile; doctors start 'pending' and only an operator can approve
  doctor_status    TEXT CHECK (doctor_status IN ('pending', 'approved', 'rejected')),
  specialty        TEXT,
  hospital         TEXT,
  license_number   TEXT,
  experience_years INTEGER,
  bio              TEXT,
  available_days   JSONB NOT NULL DEFAULT '[]'::jsonb,

  CHECK ((role = 'doctor') = (doctor_status IS NOT NULL))
);

-- Which Terms/Privacy version the person accepted, and when (DPDP consent record).
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS sessions (
  token_hash  TEXT PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at  TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

CREATE TABLE IF NOT EXISTS symptom_checks (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  data        JSONB NOT NULL
);
CREATE INDEX IF NOT EXISTS symptom_checks_user_idx ON symptom_checks(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS medications (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  dosage      TEXT NOT NULL,
  frequency   TEXT NOT NULL,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS medications_user_idx ON medications(user_id);

CREATE TABLE IF NOT EXISTS medication_logs (
  id          UUID PRIMARY KEY,
  user_id     UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  medication  JSONB NOT NULL,
  taken       BOOLEAN NOT NULL,
  logged_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS medication_logs_user_idx ON medication_logs(user_id, logged_at DESC);

CREATE TABLE IF NOT EXISTS consultations (
  id              UUID PRIMARY KEY,
  patient_id      UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  doctor_id       UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status          TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewed')),
  chief_complaint TEXT NOT NULL,
  notes           TEXT,
  snapshot        JSONB,
  doctor_notes    TEXT,
  prescriptions   TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  reviewed_at     TIMESTAMPTZ
);
-- When the patient agreed to share this record with the doctor.
ALTER TABLE consultations ADD COLUMN IF NOT EXISTS share_consent_at TIMESTAMPTZ;
CREATE INDEX IF NOT EXISTS consultations_patient_idx ON consultations(patient_id);
CREATE INDEX IF NOT EXISTS consultations_doctor_idx ON consultations(doctor_id);
`;

async function connect() {
  if (client) return client;

  if (process.env.DATABASE_URL) {
    const { Pool } = require('pg');
    // Neon and Supabase hand out links ending in sslmode=require. Upgrade that
    // to verify-full: encrypted AND the server's certificate checked, so the
    // connection can't be intercepted. (Plain "require" is due to weaken in
    // the next major version of the pg driver.)
    const url = new URL(process.env.DATABASE_URL);
    const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
    if (!local) url.searchParams.set('sslmode', 'verify-full');
    const pool = new Pool({
      connectionString: url.toString(),
      max: 5,
      ssl: local ? false : { rejectUnauthorized: true },
    });
    client = {
      query: (text, params) => pool.query(text, params),
      exec: (text) => pool.query(text),
      close: () => pool.end(),
      kind: 'postgres',
    };
  } else {
    if (isProduction) {
      throw new Error('DATABASE_URL must be set in production. Refusing to start with a local database.');
    }
    const { PGlite } = await import('@electric-sql/pglite');
    const dir = process.env.PGLITE_DIR || path.join(__dirname, '.data', 'pglite');
    if (dir !== ':memory:') require('fs').mkdirSync(dir, { recursive: true });
    const db = new PGlite(dir === ':memory:' ? undefined : dir);
    await db.waitReady;
    client = {
      query: (text, params) => db.query(text, params),
      exec: (text) => db.exec(text),
      close: () => db.close(),
      kind: 'pglite',
    };
  }

  await client.exec(SCHEMA);
  return client;
}

async function query(text, params = []) {
  if (!client) await connect();
  return client.query(text, params);
}

async function close() {
  if (client) await client.close();
  client = null;
}

module.exports = { connect, query, close, kind: () => client?.kind };
