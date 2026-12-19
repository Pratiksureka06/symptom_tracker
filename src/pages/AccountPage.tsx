import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { errorMessage } from '../lib/api';
import { Trash2, ShieldCheck } from 'lucide-react';

/**
 * The person's own account: what is stored, and a way to erase all of it.
 * Deleting needs the password again, so someone using an unlocked, signed-in
 * device can't wipe the account in one click.
 */
const AccountPage: React.FC = () => {
  const { currentUser, deleteAccount } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [confirming, setConfirming] = useState(false);
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!currentUser) return null;
  const isDoctor = currentUser.role === 'doctor';

  const handleDelete = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await deleteAccount(password);
      addToast('success', 'Your account and all its data have been deleted.');
      navigate('/', { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Could not delete the account. Please try again.'));
      setPassword('');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] py-10 px-4">
      <div className="max-w-xl mx-auto space-y-6">
        <div>
          <h1 className="app-title">Account &amp; privacy</h1>
          <p className="mt-1 text-sm text-[rgb(var(--ink-soft))]">
            Signed in as <strong>{currentUser.name}</strong> ({currentUser.email})
          </p>
        </div>

        <div className="app-panel bg-white/95 p-6 rounded-lg border border-slate-200 space-y-2">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[rgb(var(--ink))]" />
            <h2 className="text-sm font-bold text-slate-800">What we store</h2>
          </div>
          <ul className="list-disc pl-5 text-[0.8125rem] text-slate-700 space-y-1">
            <li>Your profile and a securely hashed password (we can't read your password).</li>
            {isDoctor ? (
              <li>Consultations patients sent you, and your notes and prescriptions.</li>
            ) : (
              <>
                <li>Your symptom checks and their results.</li>
                <li>Medicines and doses you log.</li>
                <li>Consultations you send to doctors, and their replies.</li>
              </>
            )}
          </ul>
          <p className="text-[0.8125rem] text-[rgb(var(--ink-soft))]">
            Only you can see your records, plus a doctor you choose to send a consultation to. Read the full{' '}
            <Link to="/privacy" className="underline">Privacy Policy</Link> and{' '}
            <Link to="/terms" className="underline">Terms</Link>.
          </p>
        </div>

        <div className="app-panel bg-white/95 p-6 rounded-lg border border-rose-200 space-y-3">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-600" />
            <h2 className="text-sm font-bold text-slate-800">Delete my account</h2>
          </div>
          <p className="text-[0.8125rem] text-slate-700">
            This permanently erases your account and everything listed above. It can't be undone.
          </p>

          {!confirming ? (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="px-4 py-2 rounded-lg border border-rose-300 text-rose-700 font-bold text-[0.8125rem] hover:bg-rose-50"
            >
              Delete my account…
            </button>
          ) : (
            <form onSubmit={handleDelete} className="space-y-3">
              <label htmlFor="delete-password" className="block text-[0.8125rem] font-bold text-slate-700">
                Enter your password to confirm
              </label>
              <input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                maxLength={128}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:ring-4 focus:ring-rose-100"
              />
              {error && (
                <p role="alert" className="text-[0.8125rem] font-semibold text-rose-700">
                  {error}
                </p>
              )}
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy || !password}
                  className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold text-[0.8125rem] disabled:opacity-50"
                >
                  {busy ? 'Deleting…' : 'Permanently delete'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirming(false);
                    setPassword('');
                    setError(null);
                  }}
                  className="px-4 py-2 rounded-lg border border-slate-200 text-slate-700 font-bold text-[0.8125rem]"
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

export default AccountPage;
