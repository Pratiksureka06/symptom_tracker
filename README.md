# MediScan

A two-stage clinical triage and differential diagnosis system.

You describe what you are feeling. MediScan tells you **which kind of doctor to see**, and gives you **a ranked list of conditions that fit**, each with an urgency level and next steps.


Built as Project-Based Learning coursework (CCE2170), Manipal University Jaipur.

---

## Running it locally

You need **Node.js 22+** and, optionally, a **Google Gemini API key**.

```bash
# 1. install
npm install
cd backend && npm install && cd ..

# 2. configure the backend
cp backend/.env.example backend/.env
#    then open backend/.env and set GEMINI_API_KEY (optional)

# 3. run — two terminals
cd backend && npm start     # API on http://localhost:3001
npm run dev                 # app on http://localhost:5173
```

Open **http://localhost:5173**. Vite forwards `/api` to the backend, so the page and the API share one origin, exactly as they do in production.

Without `DATABASE_URL`, the backend keeps a local development database in `backend/.data/` (PGlite, a real Postgres). Without a Gemini key it uses the local model and says so on screen.

| Command | What it does |
|---|---|
| `npm run dev` | Frontend dev server |
| `npm run build` | Production build into `dist/` (served by the backend) |
| `npm run lint` | ESLint |
| `cd backend && npm start` | API server (and the website, once `dist/` exists) |
| `cd backend && npm test` | Security test suite: tries the common attacks and checks they fail |
| `cd backend && npm run admin -- pending` | Doctors waiting for approval (see below) |

---

## Putting it on the internet (free)

One **Render** web service runs the backend and serves the website; one **Neon** database stores accounts.

1. **Database.** Create a free project at [neon.tech](https://neon.tech). Copy its connection string (`postgresql://…?sslmode=require`).
2. **Server.** Push this repository to GitHub. At [render.com](https://render.com) choose *New → Blueprint* and pick the repository: `render.yaml` sets everything up. When asked, paste:
   - `DATABASE_URL` — the Neon connection string
   - `GEMINI_API_KEY` — your Gemini key
3. Wait for the deploy, then open the `…onrender.com` address Render gives you. The tables are created on first start.

On the free plan the server sleeps after 15 minutes without visitors; the next visit takes about a minute to wake it.

### Approving doctors

Anyone can sign up as a doctor, but a new doctor account is **pending**: it isn't listed, can't receive consultations and sees no patient data until you approve it. There is no admin web page; you approve from your own computer, pointed at the live database:

```bash
cd backend
# put DATABASE_URL=<your Neon string> in backend/.env first
npm run admin -- pending                 # who is waiting
npm run admin -- approve doctor@email    # after checking their registration number
npm run admin -- reject  doctor@email    # refuse, or revoke later (signs them out)
npm run admin -- doctors                 # everyone and their status
```

Check each registration number against the [Indian Medical Register](https://www.nmc.org.in/information-desk/indian-medical-register/) before approving. Against the *local* development database, stop the backend first (that database allows one program at a time).

---

## Security

What the server does, and what `backend/test/security.test.js` attacks to prove it:

| Attack | Defence |
|---|---|
| Typing `/admin`, `/.env`, guessing URLs | No admin page exists. Only the built `dist/` folder is served; anything else is a 404. Error responses never contain stack traces or internals. |
| Finding the API key | The Gemini key lives only in the server's environment. It is never sent to the browser or put in the built website (checked on every build). |
| Signing up as admin / pre-approved doctor | Sign-up accepts only *patient* or *doctor*, and doctors always start *pending*. The server picks every id and status itself; extra fields are ignored. |
| Changing an id in the URL | Who you are comes only from the session. Every query is filtered by your own user id, so someone else's id finds nothing (404). |
| Guessing a password | Passwords are hashed with scrypt. After 5 wrong tries an email is locked for 15 minutes. Sign-ins are rate-limited per network. The same error is returned for a wrong email or a wrong password. Common passwords are refused. |
| Stealing a session | Session token in an HttpOnly, SameSite cookie (`Secure` and `__Host-` in production). Only its hash is stored. Signing out deletes it on the server. |
| A script in a username or anywhere else | Names allow letters and `.'-` only. React escapes all text. A strict Content-Security-Policy blocks any injected script from running. |
| SQL injection | Every query uses `$1` placeholders; input is never pasted into SQL. |
| Prompt injection | Symptoms must come from the fixed catalogue. Free text is length-capped, quoted, and fenced off as data the model is told never to obey. The model's answer is constrained to a JSON schema, then stripped of links and markup. |
| Requests forged from other sites (CSRF) | Changes require JSON, and requests from other origins are refused. |
| Flooding / running up the AI bill | Per-network rate limits on everything, tighter ones on sign-up and AI analysis, 50 KB body limit, per-account caps on stored records. |
| Leaked health data | Each person can see only their own records, plus the doctor they choose to send a consultation to. *Account & privacy* deletes the account and all its data. |

Health records are stored in your database, so you are responsible for them.

## Privacy and terms

The site has a **Privacy Policy** (`/privacy`) and **Terms & Conditions** (`/terms`), linked from the footer, sign-in, sign-up and *Account & privacy*. They describe what the code actually does: what is stored, that symptoms go to Google Gemini without name or email, that data is hosted in Singapore, and how to view, download or delete it.

Consent is asked for, and enforced by the server, at three points:

| When | What the person agrees to | If they don't |
|---|---|---|
| Sign-up | 18 or older, the Terms and Privacy Policy, storing their health information | Account not created (under-18 ages are refused too) |
| Every symptom check | A notice above the button: not a diagnosis, call 112 in an emergency, symptoms go to Gemini | Analysis refused. Signed-in people tick it once per version |
| Sending a consultation | Sharing their name, age, gender, message and any attached check with that doctor | Nothing is sent |

Each account records which version it accepted and when. The version is a date kept in two places, `src/legal/version.ts` and `backend/legal.js` (a test fails if they differ). After changing either page in substance, change that date in both: everyone is asked to accept again before their next check.

The pages name no operator and no contact address. People exercise their rights inside the app. Add a contact address if the site is used beyond a project; India's DPDP Act, 2023 expects one.

## How it works

### Two stages

**Stage 1 — organ-system triage.** Your symptoms are matched against signatures for ten body systems (respiratory, cardiovascular, gastrointestinal, neurological, dermatological, musculoskeletal, genitourinary, gynaecological, eye/ENT, infectious). This gives the body system, a confidence, and **which specialist to see**.

**Stage 2 — disease scoring.** Every condition is scored on how much of its usual symptom picture you match, weighted by symptom importance and adjusted for how common it is. That score is then modulated by the Stage 1 result, so a condition from an unlikely body system is pushed down.

### Two engines

| Engine | Role |
|---|---|
| **Google Gemini** | Primary. Constrained by a fixed JSON schema: exactly 5 conditions, only the 10 categories, only the 4 urgency levels. The backend clamps every probability to 1–99% and re-normalises if the total drifts outside 0.75–1.25. |
| **Local model** | Offline fallback. Scores from exported JSON, no Python at runtime. |

Transient failures (429, 500, 502, 503, 504, timeout) retry across a chain of models. A permanent failure (404) stops immediately. If every model fails, the local engine answers **and the interface says which engine produced the result and why**.

### The model

A Random Forest was trained offline on an augmented disease–symptom corpus, then its learned knowledge was exported to JSON rather than pickling the model:

| | |
|---|---|
| Records | 246,964 (197,571 train / 49,393 test, stratified) |
| Classes | 773 conditions |
| Features | 377 symptoms, binary |
| Top-1 accuracy | 65.81% |
| Macro F1 | 0.7033 |
| Weighted F1 | 0.7112 |

`backend/ml/output/` holds the four artifacts the server reads at startup: the conditional probability matrix, the label mapping, the symptom list and the evaluation metadata. Retraining needs the source dataset and `backend/ml/train_model.py`; the dataset is not in this repository because of its size.

---

## Honest limitations

- **The local model's numbers are not calibrated.** Each condition is scored independently and clamped at 99%, so several can report high values and the set does not sum to 1. They are a *match strength*, not a probability. This is why Gemini is the primary engine, and it is the main finding of the project.
- **Severity, duration and environmental triggers reach Gemini only.** The local model was trained on symptom presence alone and has no slot for them.
- **Age, sex, comorbidity and medication history are collected but used by neither engine.**
- **The training data is an augmented corpus** derived from published symptom–disease associations, not real patient records, so the priors reflect how the dataset was built rather than real-world prevalence.
- **The primary path needs network access.** It degrades to the local model and discloses this.

---

## Layout

```
backend/
  server.js            Express app: security middleware, analysis, serves dist/
  routes.js            accounts, doctors, consultations, history, medicines
  security.js          passwords, sessions, rate limits, CSRF
  validate.js          input validation
  db.js                Postgres (production) / PGlite (local) and the schema
  legal.js             version of the Terms and Privacy Policy in force
  scripts/admin.js     approve and reject doctors
  test/                security test suite
  dataset-engine.js    local scoring (the engine actually used)
  gemini-engine.js     Gemini calls, schema, retry chain
  category-triage.js   Stage 1, the ten body systems
  ml/output/           exported model artifacts
  ml/train_model.py    offline training
src/
  pages/               the routes, including PrivacyPage and TermsPage
  legal/               version date and layout of the legal pages
  lib/api.ts           the one way the app calls the backend
  components/
  contexts/            symptoms, auth, medication, toasts
  services/            voice input
```

Frontend: React 18, TypeScript, Vite, Tailwind CSS. Backend: Node.js, Express 5, Postgres.

---

## Notes

`backend/.env` is gitignored and must never be committed — the Gemini key belongs on the server only, never in frontend code, where it would ship to every visitor.

Symptom history, medicines and consultations are stored in the database, per account. Checks run without an account are not stored.
