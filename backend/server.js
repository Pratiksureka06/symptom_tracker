require('dotenv').config({ quiet: true });
const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const {
  Symptoms,
  CommonSymptomsList,
  SymptomDescriptions,
  DiseaseDescriptions,
  analyzeSymptoms,
  modelLoadPromise,
} = require('./dataset-engine.js');
const {
  analyzeWithGemini,
  extractSymptomsWithGemini,
  isConfigured: isGeminiConfigured,
  DEFAULT_MODEL: GEMINI_DEFAULT_MODEL,
} = require('./gemini-engine.js');
const db = require('./db.js');
const sec = require('./security.js');
const v = require('./validate.js');
const { router: accountRouter, saveCheck } = require('./routes.js');
const { LEGAL_VERSION } = require('./legal.js');

const app = express();
const port = process.env.PORT || 3001;
const isProduction = process.env.NODE_ENV === 'production';

/* Behind a hosting proxy (Render, Railway, Fly) the client's IP arrives in
   X-Forwarded-For. Trusting exactly one hop makes rate limits key on the
   real visitor; trusting more would let anyone fake their IP with a header. */
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? (isProduction ? 1 : 0)));
app.disable('x-powered-by');

/* Security headers. The Content-Security-Policy only lets the page run
   scripts from this site itself, so even if some text slipped through as
   HTML, an injected <script> or onerror= handler would not execute. */
app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: true,
    directives: {
      'default-src': ["'self'"],
      'script-src': ["'self'"],
      'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
      'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
      'img-src': ["'self'", 'data:', 'blob:'],
      'connect-src': ["'self'"],
      'worker-src': ["'self'"],
      'manifest-src': ["'self'"],
      'object-src': ["'none'"],
      'frame-ancestors': ["'none'"],
      'base-uri': ["'self'"],
      'form-action': ["'self'"],
      'upgrade-insecure-requests': isProduction ? [] : null,
    },
  },
  strictTransportSecurity: isProduction ? { maxAge: 31536000, includeSubDomains: true } : false,
  referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
  crossOriginEmbedderPolicy: false,
}));
app.use((req, res, next) => {
  res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
  next();
});

// Small JSON bodies only: nothing this API accepts is bigger than a few KB.
app.use('/api', express.json({ limit: '50kb' }));
app.use('/api', (req, res, next) => {
  res.setHeader('Cache-Control', 'no-store'); // personal data must not sit in caches
  next();
});

const extraOrigins = (process.env.FRONTEND_URL || '').split(',').map((s) => s.trim()).filter(Boolean);
if (!isProduction) extraOrigins.push('http://localhost:5173', 'http://127.0.0.1:5173');
app.use('/api', sec.csrfGuard(extraOrigins));

// Overall ceiling per IP, then tighter ones on what is expensive or sensitive.
app.use('/api', sec.rateLimiter({ windowMs: 60_000, max: 120 }));
const aiLimit = sec.rateLimiter({
  windowMs: 10 * 60_000, max: 30,
  message: 'You have run many analyses in a short time. Please wait a few minutes.',
});

app.use('/api', sec.loadUser);

/* ------------------------------------------------------------ catalogue */
app.get('/api/symptoms', (req, res) => res.json(Symptoms));
app.get('/api/common-symptoms', (req, res) => res.json(CommonSymptomsList));
app.get('/api/symptom-descriptions', (req, res) => res.json(SymptomDescriptions));
app.get('/api/disease-descriptions', (req, res) => res.json(DiseaseDescriptions));

// Which engines this server can serve, so the UI can show the active source.
app.get('/api/engines', (req, res) => {
  res.json({
    default: isGeminiConfigured() ? 'gemini' : 'ml',
    gemini: { available: isGeminiConfigured() },
    ml: { available: true },
  });
});

const catalogue = new Map();
modelLoadPromise.then(() => Symptoms.forEach((s) => catalogue.set(s.toLowerCase(), s)));

/* ----------------------------------------------------- spoken words */
/* Spoken words -> symptoms from the real catalogue.

   Gemini does the mapping so everyday wording works ("my chest hurts",
   "throwing up"). When no key is set, or the call fails, a plain word-overlap
   match against the same catalogue answers instead, so dictation degrades
   rather than stopping. Either way the result only ever contains names that
   exist in Symptoms. */
const extractLocally = (transcript, canonical) => {
  const text = ` ${String(transcript).toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ')} `;
  const STOP = new Set(['or', 'and', 'of', 'the', 'in', 'on', 'a', 'to', 'with']);

  const hits = [];
  for (const name of canonical) {
    const lower = name.toLowerCase();
    if (text.includes(` ${lower} `)) {
      hits.push({ name, score: lower.length + 100 });
      continue;
    }
    const words = lower.split(/\s+/).filter((w) => w.length > 3 && !STOP.has(w));
    if (words.length === 0) continue;
    const matched = words.filter((w) => text.includes(` ${w} `) || text.includes(` ${w}s `));
    // Every significant word must be present, so "pain" alone cannot match
    // "Sharp Chest Pain".
    if (matched.length === words.length) {
      hits.push({ name, score: lower.length });
    }
  }

  // Prefer the most specific match and drop names contained in a better one.
  hits.sort((a, b) => b.score - a.score);
  const kept = [];
  for (const h of hits) {
    if (!kept.some((k) => k.toLowerCase().includes(h.name.toLowerCase()))) kept.push(h.name);
  }
  return kept.slice(0, 12);
};

app.post('/api/extract-symptoms', aiLimit, async (req, res, next) => {
  try {
    const transcript = v.text(req.body?.transcript, { field: 'Transcript', max: 1000 });
    if (!transcript) return res.json({ symptoms: [], engine: 'none' });

    if (isGeminiConfigured()) {
      try {
        const symptoms = await extractSymptomsWithGemini(transcript, Symptoms);
        return res.json({ symptoms, engine: 'gemini' });
      } catch (error) {
        console.error('Gemini symptom extraction failed, matching locally:', error.message);
      }
    }
    res.json({ symptoms: extractLocally(transcript, Symptoms), engine: 'local' });
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------------------------------- analysis */

/** Validates an analysis request. Symptom names must come from the catalogue,
    which also means a symptom can never carry text aimed at the AI model. */
function readAnalysisRequest(body) {
  const b = body || {};
  if (!Array.isArray(b.symptoms)) {
    throw new v.ValidationError('"symptoms" must be a list of symptom names.');
  }
  if (b.symptoms.length > 30) throw new v.ValidationError('Choose at most 30 symptoms.');
  const symptoms = [...new Set(
    b.symptoms.map((s) => (typeof s === 'string' ? catalogue.get(s.trim().toLowerCase()) : undefined)).filter(Boolean),
  )];
  if (symptoms.length === 0) throw new v.ValidationError('Choose at least one symptom from the list.');

  const chosen = new Set(symptoms);
  const details = v.list(b.details, {
    field: 'Details', maxItems: 30,
    each: (d) => {
      const name = d && typeof d.name === 'string' ? catalogue.get(d.name.trim().toLowerCase()) : undefined;
      if (!name || !chosen.has(name)) return null;
      return {
        name,
        bodyArea: v.label(d.bodyArea, { field: 'Body area', max: 40 }) || 'General',
        severity: v.oneOf(d.severity, v.SEVERITIES, { field: 'Severity' }) || undefined,
        duration: v.oneOf(d.duration, v.DURATIONS, { field: 'Duration' }) || undefined,
        notes: v.text(d.notes, { field: 'Notes', max: 160 }) || undefined,
      };
    },
  });
  const triggers = v.list(b.triggers, {
    field: 'Triggers', maxItems: 15,
    // Plain text, not a label: the app's own preset is "Sleep Deficit (<5 hrs)".
    // It is shown as text and gemini-engine strips < > before the prompt.
    each: (t) => v.text(t, { field: 'Trigger', max: 40 }),
  });
  const engine = v.oneOf(b.engine, ['gemini', 'ml'], { field: 'Engine' });
  return { symptoms, details, triggers, engine };
}

const FALLBACK_NOTICE = 'The AI service did not respond, so the offline model produced these results.';

async function runAnalysis({ symptoms, details, triggers, engine }) {
  const wantGemini = engine ? engine === 'gemini' : isGeminiConfigured();
  if (wantGemini && isGeminiConfigured()) {
    try {
      const results = await analyzeWithGemini(symptoms, { details, triggers });
      return { ...results, engine: 'gemini' };
    } catch (error) {
      // The real reason goes to the server log only; it can contain provider detail.
      console.error('Gemini analysis failed, falling back to local model:', error.message);
      return { ...analyzeSymptoms(symptoms), engine: 'ml', fallbackReason: FALLBACK_NOTICE };
    }
  }
  return { ...analyzeSymptoms(symptoms), engine: 'ml' };
}

app.post('/api/analyze', aiLimit, async (req, res, next) => {
  try {
    /* The person must have accepted the notice shown above the analyse button
       (not a diagnosis; what happens to the data). Signed-in people who already
       accepted this version don't have to tick it again. */
    const alreadyAccepted = req.user?.terms_version === LEGAL_VERSION;
    if (!alreadyAccepted && req.body?.acceptTerms !== true) {
      throw new v.ValidationError('Please read the notice and tick the box to agree before analysing.');
    }
    const input = readAnalysisRequest(req.body);
    if (req.user && !alreadyAccepted) {
      await db.query('UPDATE users SET terms_version = $2, terms_accepted_at = now() WHERE id = $1', [req.user.id, LEGAL_VERSION]);
    }
    const results = await runAnalysis(input);

    // Signed-in people get the check saved to their own history.
    if (req.user) {
      const byName = new Map(input.details.map((d) => [d.name, d]));
      const check = await saveCheck(req.user.id, {
        symptoms: input.symptoms.map((name) => {
          const d = byName.get(name) || {};
          return {
            id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
            name,
            bodyArea: d.bodyArea || 'General',
            severity: d.severity,
            duration: d.duration,
            notes: d.notes,
          };
        }),
        conditions: results.conditions,
        triggers: input.triggers,
        triage: results.triage,
        differentialDiagnosis: results.differentialDiagnosis,
        engine: results.engine,
      });
      results.check = check;
    }
    res.json(results);
  } catch (err) {
    next(err);
  }
});

/* ------------------------------------- accounts, doctors, consultations */
app.use('/api', accountRouter);

// Anything else under /api is a 404, not the web page.
app.use('/api', (req, res) => res.status(404).json({ error: 'Not found.' }));

/* --------------------------------------------------------- the website
   The built frontend is served from this same server, so the session cookie
   is first-party and no cross-origin access needs to be opened up. */
const dist = path.join(__dirname, '..', 'dist');
if (fs.existsSync(path.join(dist, 'index.html'))) {
  app.use(express.static(dist, {
    index: false,
    dotfiles: 'ignore',
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }));
  // Client-side routes (/history, /login, an unknown /admin ...) get the app,
  // which shows its own "page not found". Missing files stay a plain 404.
  app.use((req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') return next();
    if (path.extname(req.path)) return next();
    // /.env, /.git/config ...: a plain 404, so scanners don't log a "hit".
    if (req.path.split('/').some((part) => part.startsWith('.'))) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(dist, 'index.html'));
  });
} else if (isProduction) {
  console.warn('dist/ not found: run "npm run build" in the project root so the website is served.');
}

app.use((req, res) => res.status(404).type('text/plain').send('Not found'));

/* ------------------------------------------------------ error handling
   Validation messages are written for the user and are shown. Anything
   else is logged here and answered with a generic message: stack traces,
   SQL and provider errors never reach the browser. */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  if (err.expose && err.status === 400) return res.status(400).json({ error: err.message });
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'The request body is not valid JSON.' });
  if (err.type === 'entity.too.large') return res.status(413).json({ error: 'The request is too large.' });
  console.error(`${req.method} ${req.path} failed:`, err);
  res.status(500).json({ error: 'Something went wrong on our side. Please try again.' });
});

/* ---------------------------------------------------------------- start */
Promise.all([modelLoadPromise, db.connect()]).then(() => {
  const server = app.listen(port, () => {
    console.log(`🚀 MediScan backend listening at http://localhost:${port}`);
    console.log(`   Database: ${db.kind() === 'postgres' ? 'Postgres (DATABASE_URL)' : 'local PGlite in backend/.data (development only)'}`);
    if (isGeminiConfigured()) {
      console.log(`   Analysis engine: Gemini (${process.env.GEMINI_MODEL || GEMINI_DEFAULT_MODEL}) — local ML model is the fallback`);
    } else {
      console.log('   Analysis engine: local ML Bayesian inference (773 diseases, 377 symptoms)');
      console.log('   Set GEMINI_API_KEY in backend/.env to use Gemini instead.');
    }
  });

  // Hosts stop the server with SIGTERM on every deploy: finish requests and
  // close the database cleanly instead of being cut off mid-write.
  const shutdown = () => {
    server.close(() => db.close().finally(() => process.exit(0)));
    setTimeout(() => process.exit(0), 5000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}).catch((err) => {
  console.error('Failed to start server:', err.message);
  process.exit(1);
});
