import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';

interface AnalysisNoticeProps {
  /** Already accepted this version (at sign-up or on an earlier check). */
  alreadyAccepted: boolean;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/**
 * Shown every time someone is about to analyse symptoms: what the result is
 * (not a diagnosis), what to do in an emergency, and where the data goes.
 * The tick box is needed only until the current terms have been accepted; the
 * server refuses the analysis without it.
 */
const AnalysisNotice: React.FC<AnalysisNoticeProps> = ({ alreadyAccepted, checked, onChange }) => (
  <div className="mb-4 p-3.5 rounded-lg border border-amber-200 bg-amber-50/70 text-[0.8125rem] text-slate-800 space-y-2">
    <div className="flex items-center gap-1.5 font-bold">
      <ShieldCheck className="h-4 w-4 text-amber-700" />
      <span>Before you check</span>
    </div>
    <ul className="list-disc pl-5 space-y-1 leading-relaxed">
      <li>
        This is <strong>not a diagnosis or medical advice</strong>. Results come from AI and statistics and can be
        wrong. Take them to a doctor.
      </li>
      <li>
        <strong>Emergency?</strong> Call <strong>112</strong> (ambulance <strong>108</strong>) now. Don't wait for a
        result.
      </li>
      <li>
        Your symptoms and notes are sent to Google's Gemini AI to analyse, without your name or email. Please don't
        type identifying details into notes.
      </li>
    </ul>

    {alreadyAccepted ? (
      <p className="text-[rgb(var(--ink-soft))]">
        You agreed to the <Link to="/terms" className="underline">Terms</Link> and{' '}
        <Link to="/privacy" className="underline">Privacy Policy</Link>.
      </p>
    ) : (
      <label className="flex items-start gap-2 pt-1 cursor-pointer">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-[rgb(var(--ink))]"
        />
        <span>
          I understand this is not medical advice, and I agree to the{' '}
          <Link to="/terms" target="_blank" className="underline font-semibold">Terms</Link> and{' '}
          <Link to="/privacy" target="_blank" className="underline font-semibold">Privacy Policy</Link>.
        </span>
      </label>
    )}
  </div>
);

export default AnalysisNotice;
