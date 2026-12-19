import React from 'react';
import { Link } from 'react-router-dom';
import { LegalLayout, Section, List } from '../legal/LegalLayout';

const TermsPage: React.FC = () => (
  <LegalLayout
    title="Terms & Conditions"
    intro={
      <>
        <p>
          These terms apply to everyone who uses MediScan (“we”, “us”). By creating an account or running a symptom
          check, you agree to them and to our <Link to="/privacy" className="underline">Privacy Policy</Link>.
        </p>
        <div className="mt-4 p-4 rounded-lg bg-rose-50 border border-rose-200 text-rose-900">
          <p className="font-bold">MediScan is not a doctor and does not give a diagnosis.</p>
          <p className="mt-1">
            In an emergency, call <strong>112</strong> (or <strong>108</strong> for an ambulance in India) or go to the
            nearest emergency department. Do not wait for MediScan or for a consultation reply.
          </p>
        </div>
      </>
    }
  >
    <Section title="1. Who can use MediScan">
      <List>
        <li>You must be 18 or older to create an account.</li>
        <li>You agree to give accurate information and to keep your password to yourself.</li>
        <li>One account is for one person. You are responsible for what happens under your account.</li>
      </List>
    </Section>

    <Section title="2. What MediScan is, and is not">
      <List>
        <li>
          MediScan is an <strong>educational, informational tool</strong>. It suggests which kind of doctor to see and
          which conditions are consistent with what you describe.
        </li>
        <li>
          It is <strong>not medical advice, not a diagnosis, and not a medical device</strong>. It has not been
          clinically validated, it cannot examine you, and its results come from artificial intelligence and statistics
          that can be wrong or incomplete.
        </li>
        <li>
          Always talk to a qualified healthcare professional about your health. Never ignore, delay or stop medical
          treatment because of something you read on MediScan.
        </li>
        <li>Using MediScan does not create a doctor–patient relationship with us.</li>
      </List>
    </Section>

    <Section title="3. Consultations with doctors">
      <List>
        <li>
          Doctors on MediScan are independent practitioners. We check each one's medical registration before they are
          listed, but we do not supervise their advice, and they alone are responsible for it.
        </li>
        <li>
          Consultations are messages, not live care. A doctor may take time to reply, or may not reply. Do not use them
          for anything urgent.
        </li>
        <li>
          When you send a consultation, you choose to share its contents (and any symptom check you attach) with that
          doctor.
        </li>
      </List>
    </Section>

    <Section title="4. If you are a doctor">
      <List>
        <li>
          You must be a registered medical practitioner with the National Medical Commission or a State Medical
          Council, and the details you give us must be true. We may refuse, suspend or remove an account we cannot
          verify.
        </li>
        <li>
          You are professionally responsible for any advice or prescription you give, and you must follow India's
          Telemedicine Practice Guidelines and the law that applies to your practice.
        </li>
        <li>
          Use patients' information only to respond to their consultation, and keep it confidential.
        </li>
      </List>
    </Section>

    <Section title="5. Acceptable use">
      <p>You agree not to:</p>
      <List>
        <li>break the law, or use MediScan to harm anyone;</li>
        <li>pretend to be someone else, or to be a doctor when you are not;</li>
        <li>enter someone else's health information without their permission;</li>
        <li>
          try to break into, overload, scan, scrape or disrupt MediScan, or reach data that isn't yours;
        </li>
        <li>use automated tools to send requests, or use the AI for anything other than checking symptoms.</li>
      </List>
    </Section>

    <Section title="6. Your content">
      <p>
        What you enter stays yours. You allow us to store and process it only as needed to provide MediScan, as
        described in the Privacy Policy. You can delete it at any time from{' '}
        <Link to="/account" className="underline">Account &amp; privacy</Link>.
      </p>
    </Section>

    <Section title="7. Availability">
      <p>
        MediScan is free and provided “as is”. It may be slow to start, unavailable at times, or changed or withdrawn
        without notice. We do not promise that it will be error-free or always available.
      </p>
    </Section>

    <Section title="8. Limitation of liability">
      <p>
        To the fullest extent the law allows, we are not liable for any loss or harm arising from your use of
        MediScan, from decisions made on the basis of its results, or from advice given by doctors you contact
        through it. Nothing in these terms limits liability that cannot be limited by law.
      </p>
    </Section>

    <Section title="9. Ending your use">
      <p>
        You can stop using MediScan and delete your account at any time. We may suspend or close an account that breaks
        these terms.
      </p>
    </Section>

    <Section title="10. Changes and governing law">
      <List>
        <li>
          If we change these terms in a way that matters, we will update the date at the top and ask you to accept the
          new version before your next symptom check.
        </li>
        <li>These terms are governed by the laws of India.</li>
      </List>
    </Section>
  </LegalLayout>
);

export default TermsPage;
