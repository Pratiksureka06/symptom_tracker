import React from 'react';
import { Link } from 'react-router-dom';
import { LegalLayout, Section, List } from '../legal/LegalLayout';

/*
 * Written to match what the code actually does. If the app starts collecting
 * something new, sending data somewhere new, or keeping it longer, update this
 * page and bump LEGAL_VERSION (src/legal/version.ts and backend/legal.js).
 */
const PrivacyPage: React.FC = () => (
  <LegalLayout
    title="Privacy Policy"
    intro={
      <>
        <p>
          MediScan (“we”, “us”) is an educational symptom-checking service. This page explains what information we
          collect, why, who else handles it, and the control you have over it. We wrote it to be read, not skimmed past.
        </p>
        <div className="mt-4 p-4 rounded-lg bg-[rgb(var(--app-raised))]/60 border border-[rgb(var(--app-border))]/60">
          <p className="font-bold text-slate-800">In short</p>
          <List>
            <li>We collect what you type into MediScan, and nothing about you from anywhere else.</li>
            <li>Your health records are visible only to you, and to a doctor you choose to send a consultation to.</li>
            <li>Your symptoms are sent to Google's Gemini AI to produce results. Your name and email are not.</li>
            <li>No advertising, no tracking, no analytics, and we never sell your data.</li>
            <li>You can download your history and delete your account, with everything in it, at any time.</li>
          </List>
        </div>
      </>
    }
  >
    <Section title="1. What we collect">
      <p><strong>When you create an account</strong></p>
      <List>
        <li>Your name, email address and account type (patient or doctor).</li>
        <li>Your password, stored only as a one-way scrypt hash. We cannot read it.</li>
        <li>Patients, if you choose to give them: age, gender, existing conditions and an emergency contact number.</li>
        <li>
          Doctors: specialty, hospital or clinic, medical registration number, years of practice and a short bio. Once
          we verify a doctor, this profile (but not their email) is shown publicly in the doctor directory.
        </li>
        <li>The date and version of these terms that you accepted.</li>
      </List>

      <p><strong>When you use MediScan</strong></p>
      <List>
        <li>
          Symptom checks: the symptoms you pick, their severity and duration, any notes and lifestyle triggers you add,
          and the results.
        </li>
        <li>Medicines you add and the doses you log.</li>
        <li>
          Consultations: what you send a doctor (your reason, notes and, if you attach it, a symptom check) and the
          doctor's notes and prescriptions in reply.
        </li>
      </List>

      <p><strong>Technical information</strong></p>
      <List>
        <li>
          One cookie, which keeps you signed in. It is essential, holds a random code rather than any personal
          information, and expires after 7 days or when you sign out. We use no other cookies.
        </li>
        <li>
          Your IP address, held briefly in the server's memory to stop abuse (for example, too many sign-in attempts)
          and not stored in our database. Our hosting provider may keep standard request logs, which include IP addresses, for a short time.
        </li>
      </List>
    </Section>

    <Section title="2. Why we use it">
      <List>
        <li>To run the service: analyse your symptoms, keep your history and medicines, and deliver consultations.</li>
        <li>To keep it secure: sign-in, preventing abuse, and verifying that doctors are genuine.</li>
      </List>
      <p>
        We process your information on the basis of the consent you give when you create an account or run a check
        (under India's Digital Personal Data Protection Act, 2023). We do not use it for advertising, profiling or any
        purpose not listed here.
      </p>
    </Section>

    <Section title="3. Who else handles it">
      <List>
        <li>
          <strong>Google (Gemini API)</strong> receives the symptoms, severity, duration, notes and triggers of each
          check, and the text of anything you dictate, to produce the analysis. It does <em>not</em> receive your
          name, email or account details. Google's handling is governed by its own terms. When the service runs on
          Gemini's free tier, Google may use what it receives to improve its products, and people at Google may read
          it. <strong>So please don't type names, phone numbers or other identifying details into notes.</strong>
        </li>
        <li>
          <strong>Your web browser's speech service.</strong> If you use the microphone, your browser turns speech into
          text. In Google Chrome and most other browsers, this sends the audio to the browser maker (for Chrome,
          Google).
        </li>
        <li>
          <strong>Render</strong> (website hosting) and <strong>Neon</strong> (database) store and run MediScan on our
          behalf, on servers in <strong>Singapore</strong>. Your data is therefore stored outside India.
        </li>
        <li>
          <strong>Google Fonts</strong> supplies the typefaces, so your browser contacts Google's servers (which see
          your IP address) when a page loads.
        </li>
        <li>
          <strong>Doctors you choose.</strong> A doctor sees only consultations you send them, plus your name, age and
          gender. No one else on MediScan can see your records.
        </li>
      </List>
      <p>We do not sell, rent or trade personal information, and we do not share it with advertisers.</p>
    </Section>

    <Section title="4. Checks without an account">
      <p>
        You can run a symptom check without signing up. It is analysed as described above but not saved: it lasts
        only until you close or refresh the page.
      </p>
    </Section>

    <Section title="5. How long we keep it">
      <List>
        <li>Your account and records: until you delete them or your account.</li>
        <li>
          Automatic limits: we keep your most recent 500 symptom checks and 5,000 dose logs, and remove older ones.
        </li>
        <li>Sign-in sessions: 7 days, or until you sign out.</li>
        <li>
          When you delete something, it is removed from the live database immediately. Copies may remain in the database
          provider's short-term backups for a limited time before they too are erased.
        </li>
      </List>
    </Section>

    <Section title="6. How we protect it">
      <List>
        <li>All connections are encrypted (HTTPS, and TLS between our server and the database).</li>
        <li>Passwords are hashed, and sign-in is protected against password guessing.</li>
        <li>
          Every request for personal data is checked on the server, so one account can never read another's records.
        </li>
        <li>Doctors are only given access after we check their medical registration.</li>
      </List>
      <p>No system is perfectly secure, but we have built MediScan to protect your information carefully.</p>
    </Section>

    <Section title="7. Your rights and choices">
      <List>
        <li>
          <strong>See your data:</strong> your <Link to="/history" className="underline">history</Link>,{' '}
          <Link to="/medication" className="underline">medicines</Link> and{' '}
          <Link to="/my-consultations" className="underline">consultations</Link> pages show everything we hold about
          your health.
        </li>
        <li>
          <strong>Download it:</strong> the history page exports your checks as PDF or CSV.
        </li>
        <li>
          <strong>Erase it, and withdraw consent:</strong>{' '}
          <Link to="/account" className="underline">Account &amp; privacy</Link> deletes your account and all its
          records permanently. Signing out does not delete anything.
        </li>
        <li>
          <strong>Remove single items:</strong> delete individual checks or medicines at any time.
        </li>
      </List>
    </Section>

    <Section title="8. Children">
      <p>MediScan accounts are only for people aged 18 or over. We do not knowingly hold data about children.</p>
    </Section>

    <Section title="9. Changes to this policy">
      <p>
        If we change this policy in a way that matters, we will update the date at the top and ask you to accept the
        new version before your next symptom check.
      </p>
    </Section>
  </LegalLayout>
);

export default PrivacyPage;
