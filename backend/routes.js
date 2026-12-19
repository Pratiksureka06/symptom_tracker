/**
 * Accounts, doctors, consultations and each person's own health records.
 *
 * Access rules, enforced here and nowhere else:
 *  - Who you are comes only from the session cookie (req.user). Ids, roles
 *    and owners in the request body or URL are never trusted.
 *  - Every query on personal data is filtered by the signed-in user's id, so
 *    changing an id in the URL finds nothing (404), never someone else's row.
 *  - Sign-up can create a patient or a *pending* doctor, nothing else. There
 *    is no admin role on the web: doctors are approved from the server's
 *    command line (scripts/admin.js).
 */
const crypto = require('crypto');
const express = require('express');
const db = require('./db.js');
const v = require('./validate.js');
const sec = require('./security.js');
const { LEGAL_VERSION } = require('./legal.js');

const router = express.Router();

/* ---------------------------------------------------------------- shapes
   Explicit allow-lists of fields. A password hash, session or internal
   column can't leak because nothing is sent unless it is listed here. */
const publicDoctor = (u) => ({
  id: u.id,
  name: u.name,
  role: 'doctor',
  specialty: u.specialty,
  hospital: u.hospital,
  licenseNumber: u.license_number,
  experienceYears: u.experience_years,
  bio: u.bio,
  availableDays: u.available_days || [],
});

const selfView = (u) => ({
  ...baseSelfView(u),
  // Has this person accepted the Terms and Privacy Policy now in force?
  termsAccepted: u.terms_version === LEGAL_VERSION,
});

const baseSelfView = (u) =>
  u.role === 'doctor'
    ? { ...publicDoctor(u), email: u.email, status: u.doctor_status }
    : {
        id: u.id,
        name: u.name,
        email: u.email,
        role: 'patient',
        age: u.age ?? undefined,
        gender: u.gender ?? undefined,
        existingConditions: u.existing_conditions || [],
        emergencyContact: u.emergency_contact || '',
      };

const consultationView = (c) => ({
  id: c.id,
  patientId: c.patient_id,
  patientName: c.patient_name,
  patientAge: c.patient_age ?? undefined,
  patientGender: c.patient_gender ?? undefined,
  doctorId: c.doctor_id,
  doctorName: c.doctor_name,
  doctorSpecialty: c.doctor_specialty,
  date: c.created_at,
  status: c.status,
  chiefComplaint: c.chief_complaint,
  notes: c.notes ?? undefined,
  symptomCheckSnapshot: c.snapshot ?? undefined,
  doctorNotes: c.doctor_notes ?? undefined,
  prescriptions: c.prescriptions ?? undefined,
  reviewedAt: c.reviewed_at ?? undefined,
});

const checkView = (row) => ({ id: row.id, date: row.created_at, ...row.data });

/** Wraps an async handler so a rejected promise reaches the error handler. */
const handle = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/* ------------------------------------------------------------------ auth */
const registerLimit = sec.rateLimiter({
  windowMs: 60 * 60_000, max: 5,
  message: 'Too many accounts created from this network. Try again in an hour.',
});
const loginLimit = sec.rateLimiter({
  windowMs: 15 * 60_000, max: 20,
  message: 'Too many sign-in attempts. Please wait 15 minutes.',
});

router.post('/auth/register', registerLimit, handle(async (req, res) => {
  const b = req.body || {};
  if (b.acceptTerms !== true) {
    throw new v.ValidationError('Please confirm you are 18 or older and accept the Terms and Privacy Policy.');
  }
  const role = v.oneOf(b.role, ['patient', 'doctor'], { field: 'Account type', required: true });
  const email = v.email(b.email);
  const password = v.newPassword(b.password, email);
  const name = v.personName(b.name);

  const id = crypto.randomUUID();
  const passwordHash = await sec.hashPassword(password);

  try {
    if (role === 'doctor') {
      const doctorName = /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`;
      await db.query(
        `INSERT INTO users (id, email, password_hash, role, name, doctor_status, specialty, hospital,
                            license_number, experience_years, bio, available_days, terms_version, terms_accepted_at)
         VALUES ($1, $2, $3, 'doctor', $4, 'pending', $5, $6, $7, $8, $9, $10::jsonb, $11, now())`,
        [
          id, email, passwordHash, doctorName,
          v.oneOf(b.specialty, v.SPECIALTIES, { field: 'Specialty', required: true }),
          v.label(b.hospital, { field: 'Hospital or clinic', max: 120, required: true }),
          v.label(b.licenseNumber, { field: 'Licence / registration number', max: 40, required: true }),
          v.int(b.experienceYears, { field: 'Years of practice', min: 0, max: 60 }) ?? 0,
          v.text(b.bio, { field: 'Bio', max: 600, multiline: true }),
          JSON.stringify(
            b.availableDays === undefined
              ? ['Mon', 'Tue', 'Wed', 'Thu', 'Fri']
              : [...new Set(v.list(b.availableDays, { field: 'Available days', maxItems: 7, each: (d) => v.oneOf(d, v.DAYS, { field: 'Day', required: true }) }))],
          ),
          LEGAL_VERSION,
        ],
      );
    } else {
      const contact = v.text(b.emergencyContact, { field: 'Emergency contact', max: 20 });
      if (contact && !/^\+?[0-9][0-9 ()-]{5,19}$/.test(contact)) {
        throw new v.ValidationError('Emergency contact must be a phone number.');
      }
      await db.query(
        `INSERT INTO users (id, email, password_hash, role, name, age, gender, existing_conditions, emergency_contact,
                            terms_version, terms_accepted_at)
         VALUES ($1, $2, $3, 'patient', $4, $5, $6, $7::jsonb, $8, $9, now())`,
        [
          id, email, passwordHash, name,
          // Accounts are for adults: under the DPDP Act a child's data needs verified parental consent.
          v.int(b.age, { field: 'Age', min: 18, max: 120 }),
          v.oneOf(b.gender, v.GENDERS, { field: 'Gender' }),
          JSON.stringify(v.list(b.existingConditions, {
            field: 'Existing conditions', maxItems: 20,
            each: (c) => v.label(c, { field: 'Condition', max: 80 }),
          })),
          contact,
          LEGAL_VERSION,
        ],
      );
    }
  } catch (err) {
    if (err.code === '23505') {
      return res.status(409).json({ error: 'An account with this email already exists. Try signing in.' });
    }
    throw err;
  }

  await sec.startSession(res, id);
  const { rows } = await db.query('SELECT * FROM users WHERE id = $1', [id]);
  res.status(201).json({ user: selfView(rows[0]) });
}));

router.post('/auth/login', loginLimit, handle(async (req, res) => {
  const b = req.body || {};
  // One message for every failure, so it can't be used to find out who has an account.
  const FAIL = 'Email or password is incorrect.';
  if (typeof b.email !== 'string' || typeof b.password !== 'string' || b.password.length > 128) {
    return res.status(401).json({ error: FAIL });
  }
  const email = b.email.trim().toLowerCase().slice(0, 254);

  const lockedMs = sec.loginLockedFor(email);
  if (lockedMs > 0) {
    res.setHeader('Retry-After', Math.ceil(lockedMs / 1000));
    return res.status(429).json({ error: `Too many wrong passwords. Try again in ${Math.ceil(lockedMs / 60000)} minutes.` });
  }

  const { rows } = await db.query('SELECT * FROM users WHERE email = $1', [email]);
  const user = rows[0];
  const ok = user ? await sec.verifyPassword(b.password, user.password_hash) : (await sec.burnPasswordCheck(b.password), false);

  if (!ok) {
    sec.recordLoginFailure(email);
    return res.status(401).json({ error: FAIL });
  }

  sec.clearLoginFailures(email);
  await sec.endSession(req, res); // a fresh session id on every sign-in
  await sec.startSession(res, user.id);
  res.json({ user: selfView(user) });
}));

router.post('/auth/logout', handle(async (req, res) => {
  await sec.endSession(req, res);
  res.json({ ok: true });
}));

router.get('/auth/me', (req, res) => {
  res.json({ user: req.user ? selfView(req.user) : null });
});

/** Deletes the account and, through ON DELETE CASCADE, every record it owns. */
router.delete('/account', sec.requireUser, loginLimit, handle(async (req, res) => {
  const password = req.body?.password;
  if (typeof password !== 'string' || !(await sec.verifyPassword(password, req.user.password_hash))) {
    return res.status(401).json({ error: 'Password is incorrect.' });
  }
  await db.query('DELETE FROM users WHERE id = $1', [req.user.id]);
  await sec.endSession(req, res);
  res.json({ ok: true });
}));

/* --------------------------------------------------------------- doctors */
router.get('/doctors', handle(async (req, res) => {
  const specialty = typeof req.query.specialty === 'string' ? req.query.specialty.slice(0, 60) : '';
  const { rows } = await db.query(
    `SELECT * FROM users
      WHERE role = 'doctor' AND doctor_status = 'approved'
        AND ($1 = '' OR specialty ILIKE '%' || $1 || '%')
      ORDER BY name`,
    [specialty.replace(/[%_\\]/g, '')],
  );
  res.json(rows.map(publicDoctor));
}));

/* --------------------------------------------------------- consultations */
const CONSULTATION_SELECT = `
  SELECT c.*, p.name AS patient_name, p.age AS patient_age, p.gender AS patient_gender,
         d.name AS doctor_name, d.specialty AS doctor_specialty
    FROM consultations c
    JOIN users p ON p.id = c.patient_id
    JOIN users d ON d.id = c.doctor_id`;

router.get('/consultations', sec.requireUser, handle(async (req, res) => {
  const u = req.user;
  if (u.role === 'patient') {
    const { rows } = await db.query(`${CONSULTATION_SELECT} WHERE c.patient_id = $1 ORDER BY c.created_at DESC`, [u.id]);
    return res.json(rows.map(consultationView));
  }
  if (u.doctor_status !== 'approved') {
    return res.status(403).json({ error: 'Your doctor account is waiting for verification.' });
  }
  const { rows } = await db.query(`${CONSULTATION_SELECT} WHERE c.doctor_id = $1 ORDER BY c.created_at DESC`, [u.id]);
  res.json(rows.map(consultationView));
}));

const consultationLimit = sec.rateLimiter({
  windowMs: 60 * 60_000, max: 10, key: (req) => req.user.id,
  message: 'You have sent many consultation requests. Please wait before sending more.',
});

router.post('/consultations', sec.requirePatient, consultationLimit, handle(async (req, res) => {
  const b = req.body || {};
  const doctorId = v.uuid(b.doctorId);
  const doctor = doctorId
    ? (await db.query(`SELECT id FROM users WHERE id = $1 AND role = 'doctor' AND doctor_status = 'approved'`, [doctorId])).rows[0]
    : null;
  if (!doctor) return res.status(404).json({ error: 'That doctor was not found.' });

  if (b.shareConsent !== true) {
    throw new v.ValidationError('Please confirm you agree to share this information with the doctor.');
  }
  const chiefComplaint = v.text(b.chiefComplaint, { field: 'Reason for consultation', max: 200, required: true });
  const notes = v.text(b.notes, { field: 'Notes', max: 1000, multiline: true });

  // The snapshot is copied from the patient's own saved check on the server,
  // never taken from the request, so it can't be forged or point at someone else's.
  let snapshot = null;
  if (b.checkId !== undefined && b.checkId !== null) {
    const checkId = v.uuid(b.checkId);
    const row = checkId
      ? (await db.query('SELECT * FROM symptom_checks WHERE id = $1 AND user_id = $2', [checkId, req.user.id])).rows[0]
      : null;
    if (!row) return res.status(404).json({ error: 'That symptom check was not found.' });
    snapshot = checkView(row);
  }

  const { rows: [{ count }] } = await db.query(
    `SELECT count(*)::int AS count FROM consultations WHERE patient_id = $1 AND status = 'pending'`, [req.user.id],
  );
  if (count >= 25) return res.status(429).json({ error: 'You have 25 consultations waiting. Please wait for replies first.' });

  const id = crypto.randomUUID();
  await db.query(
    `INSERT INTO consultations (id, patient_id, doctor_id, chief_complaint, notes, snapshot, share_consent_at)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, now())`,
    [id, req.user.id, doctor.id, chiefComplaint, notes, snapshot ? JSON.stringify(snapshot) : null],
  );
  const { rows } = await db.query(`${CONSULTATION_SELECT} WHERE c.id = $1`, [id]);
  res.status(201).json(consultationView(rows[0]));
}));

router.patch('/consultations/:id/review', sec.requireApprovedDoctor, handle(async (req, res) => {
  const id = v.uuid(req.params.id);
  const doctorNotes = v.text(req.body?.doctorNotes, { field: 'Clinical notes', max: 4000, required: true, multiline: true });
  const prescriptions = v.text(req.body?.prescriptions, { field: 'Prescriptions', max: 2000, multiline: true });

  // doctor_id = the signed-in doctor: another doctor's consultation id finds nothing.
  const { rows } = id
    ? await db.query(
        `UPDATE consultations SET status = 'reviewed', doctor_notes = $3, prescriptions = $4, reviewed_at = now()
          WHERE id = $1 AND doctor_id = $2 RETURNING id`,
        [id, req.user.id, doctorNotes, prescriptions],
      )
    : { rows: [] };
  if (!rows[0]) return res.status(404).json({ error: 'Consultation not found.' });

  const full = await db.query(`${CONSULTATION_SELECT} WHERE c.id = $1`, [id]);
  res.json(consultationView(full.rows[0]));
}));

/* ----------------------------------------------- symptom history (own only) */
router.get('/history', sec.requireUser, handle(async (req, res) => {
  const { rows } = await db.query(
    'SELECT * FROM symptom_checks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 500', [req.user.id],
  );
  res.json(rows.map(checkView));
}));

router.delete('/history', sec.requireUser, handle(async (req, res) => {
  await db.query('DELETE FROM symptom_checks WHERE user_id = $1', [req.user.id]);
  res.json({ ok: true });
}));

router.delete('/history/:id', sec.requireUser, handle(async (req, res) => {
  const id = v.uuid(req.params.id);
  const { rows } = id
    ? await db.query('DELETE FROM symptom_checks WHERE id = $1 AND user_id = $2 RETURNING id', [id, req.user.id])
    : { rows: [] };
  if (!rows[0]) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));

/* --------------------------------------------------- medicines (own only) */
const medicationView = (m) => ({ id: m.id, name: m.name, dosage: m.dosage, frequency: m.frequency });
const logView = (l) => ({ id: l.id, date: l.logged_at, medication: l.medication, taken: l.taken });

router.get('/medications', sec.requireUser, handle(async (req, res) => {
  const { rows } = await db.query('SELECT * FROM medications WHERE user_id = $1 ORDER BY created_at', [req.user.id]);
  res.json(rows.map(medicationView));
}));

router.post('/medications', sec.requireUser, handle(async (req, res) => {
  const b = req.body || {};
  const name = v.label(b.name, { field: 'Medicine name', max: 80, required: true });
  const dosage = v.text(b.dosage, { field: 'Dosage', max: 60, required: true });
  const frequency = v.text(b.frequency, { field: 'Frequency', max: 60, required: true });

  const { rows: [{ count }] } = await db.query('SELECT count(*)::int AS count FROM medications WHERE user_id = $1', [req.user.id]);
  if (count >= 100) return res.status(400).json({ error: 'You can track at most 100 medicines.' });

  const id = crypto.randomUUID();
  const { rows } = await db.query(
    'INSERT INTO medications (id, user_id, name, dosage, frequency) VALUES ($1, $2, $3, $4, $5) RETURNING *',
    [id, req.user.id, name, dosage, frequency],
  );
  res.status(201).json(medicationView(rows[0]));
}));

router.delete('/medications/:id', sec.requireUser, handle(async (req, res) => {
  const id = v.uuid(req.params.id);
  const { rows } = id
    ? await db.query('DELETE FROM medications WHERE id = $1 AND user_id = $2 RETURNING id', [id, req.user.id])
    : { rows: [] };
  if (!rows[0]) return res.status(404).json({ error: 'Not found.' });
  res.json({ ok: true });
}));

router.get('/medication-logs', sec.requireUser, handle(async (req, res) => {
  const { rows } = await db.query(
    'SELECT * FROM medication_logs WHERE user_id = $1 ORDER BY logged_at DESC LIMIT 1000', [req.user.id],
  );
  res.json(rows.map(logView));
}));

router.post('/medication-logs', sec.requireUser, handle(async (req, res) => {
  const medId = v.uuid(req.body?.medicationId);
  if (typeof req.body?.taken !== 'boolean') throw new v.ValidationError('"taken" must be true or false.');
  const med = medId
    ? (await db.query('SELECT * FROM medications WHERE id = $1 AND user_id = $2', [medId, req.user.id])).rows[0]
    : null;
  if (!med) return res.status(404).json({ error: 'That medicine was not found.' });

  const id = crypto.randomUUID();
  const { rows } = await db.query(
    'INSERT INTO medication_logs (id, user_id, medication, taken) VALUES ($1, $2, $3::jsonb, $4) RETURNING *',
    [id, req.user.id, JSON.stringify(medicationView(med)), req.body.taken],
  );
  // Keep the newest 5000 entries per person.
  await db.query(
    `DELETE FROM medication_logs WHERE user_id = $1 AND id NOT IN
       (SELECT id FROM medication_logs WHERE user_id = $1 ORDER BY logged_at DESC LIMIT 5000)`,
    [req.user.id],
  );
  res.status(201).json(logView(rows[0]));
}));

/** Saves a finished analysis to the signed-in person's history. */
async function saveCheck(userId, data) {
  const id = crypto.randomUUID();
  const { rows } = await db.query(
    'INSERT INTO symptom_checks (id, user_id, data) VALUES ($1, $2, $3::jsonb) RETURNING *',
    [id, userId, JSON.stringify(data)],
  );
  await db.query(
    `DELETE FROM symptom_checks WHERE user_id = $1 AND id NOT IN
       (SELECT id FROM symptom_checks WHERE user_id = $1 ORDER BY created_at DESC LIMIT 500)`,
    [userId],
  );
  return checkView(rows[0]);
}

module.exports = { router, saveCheck };
