/**
 * Input validation. Every value from a request is untrusted: these helpers
 * return a clean value or throw a ValidationError whose message is safe to
 * show the person who sent it.
 */

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
    this.expose = true;
  }
}

// C0/C1 control characters, bidi overrides and zero-width characters. Allowed
// through, they let text pretend to be something else ("admin" spelt with an
// invisible character, or text that renders right-to-left).
const INVISIBLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF]/g;

/** Free text: trimmed, invisible characters removed, length capped. */
function text(value, { field, max, min = 0, required = false, multiline = false } = {}) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${field} is required.`);
    return null;
  }
  if (typeof value !== 'string') throw new ValidationError(`${field} must be text.`);
  let v = value.replace(INVISIBLE, '');
  v = multiline ? v.replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n') : v.replace(/\s+/g, ' ');
  v = v.trim();
  if (required && v.length === 0) throw new ValidationError(`${field} is required.`);
  if (v.length < min) throw new ValidationError(`${field} must be at least ${min} characters.`);
  if (v.length > max) throw new ValidationError(`${field} must be at most ${max} characters.`);
  return v.length ? v : null;
}

/**
 * A person's name: letters (any script), spaces, and . ' - only. No digits, no
 * angle brackets, no symbols, so a name can never carry markup or a script.
 */
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
function personName(value, field = 'Name') {
  const v = text(value, { field, max: 80, min: 2, required: true });
  if (!NAME_RE.test(v)) {
    throw new ValidationError(`${field} can only contain letters, spaces, and . ' -`);
  }
  return v;
}

/**
 * Short labels (hospital, licence, medicine, condition). Any ordinary text is
 * fine ("Vitamin D3 + Calcium", "Apollo Hospitals – Chennai"); only < and >
 * are refused, since a label never needs them and they are what markup is
 * made of. Display safety does not rest on this: React prints all text as
 * text, and the Content-Security-Policy blocks injected scripts.
 */
function label(value, { field, max, required = false }) {
  const v = text(value, { field, max, required });
  if (v !== null && /[<>]/.test(v)) {
    throw new ValidationError(`${field} can't contain < or >.`);
  }
  return v;
}

const EMAIL_RE = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;
function email(value) {
  if (typeof value !== 'string') throw new ValidationError('Enter a valid email address.');
  const v = value.trim().toLowerCase();
  if (v.length > 254 || !EMAIL_RE.test(v)) throw new ValidationError('Enter a valid email address.');
  return v;
}

// The most common passwords in public breach lists; an attacker tries these first.
const COMMON_PASSWORDS = new Set([
  'password', 'password1', 'password123', '12345678', '123456789', '1234567890',
  'qwerty123', 'qwertyuiop', '11111111', '00000000', 'iloveyou', 'abc12345',
  'admin123', 'welcome1', 'letmein1', 'passw0rd', 'football', 'baseball',
  'sunshine', 'princess', 'trustno1', '1q2w3e4r', 'qwerty12', 'asdfghjk',
  'mediscan', 'mediscan1', 'mediscan123', 'india123', 'password@123',
]);
function newPassword(value, emailValue) {
  if (typeof value !== 'string') throw new ValidationError('Password is required.');
  if (value.length < 10) throw new ValidationError('Password must be at least 10 characters.');
  if (value.length > 128) throw new ValidationError('Password must be at most 128 characters.');
  const lower = value.toLowerCase();
  if (COMMON_PASSWORDS.has(lower) || /^(.)\1+$/.test(value)) {
    throw new ValidationError('That password is too common. Choose a less guessable one.');
  }
  if (emailValue && lower.includes(emailValue.split('@')[0]) && emailValue.split('@')[0].length >= 4) {
    throw new ValidationError('Password must not contain your email name.');
  }
  return value;
}

function int(value, { field, min, max, required = false }) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${field} is required.`);
    return null;
  }
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isInteger(n) || n < min || n > max) {
    throw new ValidationError(`${field} must be a whole number from ${min} to ${max}.`);
  }
  return n;
}

function oneOf(value, allowed, { field, required = false }) {
  if (value === undefined || value === null || value === '') {
    if (required) throw new ValidationError(`${field} is required.`);
    return null;
  }
  if (!allowed.includes(value)) throw new ValidationError(`${field} is not a valid choice.`);
  return value;
}

function list(value, { field, maxItems, each }) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ValidationError(`${field} must be a list.`);
  if (value.length > maxItems) throw new ValidationError(`${field} can have at most ${maxItems} items.`);
  return value.map((v) => each(v)).filter((v) => v !== null);
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
/** Returns null (not an error) for a malformed id, so callers answer 404. */
function uuid(value) {
  return typeof value === 'string' && UUID_RE.test(value) ? value.toLowerCase() : null;
}

const SPECIALTIES = [
  'Pulmonologist / Respiratory Specialist',
  'Cardiologist',
  'Neurologist',
  'Dermatologist',
  'Gastroenterologist',
  'General Physician / Internist',
  'ENT Specialist / Otolaryngologist',
  'Orthopedic / Musculoskeletal Specialist',
  'Infectious Disease Specialist',
];
const GENDERS = ['Male', 'Female', 'Non-binary', 'Prefer not to say'];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SEVERITIES = ['mild', 'moderate', 'severe'];
const DURATIONS = ['Less than 24 hours', '1-3 days', '4-7 days', '1-2 weeks', 'More than 2 weeks'];

module.exports = {
  ValidationError,
  text,
  personName,
  label,
  email,
  newPassword,
  int,
  oneOf,
  list,
  uuid,
  SPECIALTIES,
  GENDERS,
  DAYS,
  SEVERITIES,
  DURATIONS,
};
