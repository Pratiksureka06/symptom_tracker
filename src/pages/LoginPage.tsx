import React, { useState } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { errorMessage, safeRedirectPath } from '../lib/api';
import { Lock, Mail, ArrowRight, ShieldCheck } from 'lucide-react';

const LoginPage: React.FC = () => {
  const { login } = useAuth();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  // Where to go after signing in: the protected page that sent us here, if any.
  const from = safeRedirectPath((location.state as { from?: string } | null)?.from);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }
    setIsLoading(true);
    try {
      const user = await login(email, password);
      addToast('success', `Welcome back, ${user.name}.`);
      navigate(from ?? (user.role === 'doctor' ? '/doctor-portal' : '/'), { replace: true });
    } catch (err) {
      setError(errorMessage(err, 'Sign-in failed. Please try again.'));
      setPassword('');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-4rem)] py-12 px-4 sm:px-6 lg:px-8 flex flex-col justify-center">
      <div className="max-w-md w-full mx-auto space-y-6">
        {/* Brand Header */}
        <div className="text-center">
          <div className="bg-[rgb(var(--ink))] hover:bg-[rgb(var(--field-low))] inline-flex items-center justify-center w-14 h-14 rounded-lg text-white mb-4">
            <ShieldCheck className="w-8 h-8" />
          </div>
          <h1 className="app-title">
            Sign in to MediScan
          </h1>
          <p className="mt-1 text-sm text-[rgb(var(--ink-soft))]">
            Your checks and history, on whichever device you use next.
          </p>
        </div>

        {/* Main Login Card */}
        <div className="app-panel bg-white/95 p-6 sm:p-8 rounded-lg border border-slate-200/80">
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label htmlFor="login-email" className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[rgb(var(--ink-soft))] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                  required
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-password" className="block text-[0.8125rem] font-bold text-slate-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[rgb(var(--ink-soft))] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type="password"
                  autoComplete="current-password"
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-10 pr-4 py-2.5 text-sm bg-[rgb(var(--app-ground))] border border-slate-200 rounded-lg focus:outline-none focus:border-[rgb(var(--app-border))] focus:ring-4 focus:ring-[rgb(var(--app-border))]/10 transition-colors text-slate-900"
                />
              </div>
            </div>

            {error && (
              <p role="alert" className="text-[0.8125rem] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                {error}
              </p>
            )}

            <div className="pt-2">
              <button
                type="submit"
                disabled={isLoading}
                className="bg-[rgb(var(--ink))] hover:bg-[rgb(var(--field-low))] w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-white font-bold text-sm active:scale-[0.99] transition-colors disabled:opacity-50"
              >
                <span>{isLoading ? 'Signing in…' : 'Sign in'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </form>

          <div className="mt-6 pt-4 border-t border-slate-100 text-center">
            <p className="text-[0.8125rem] text-[rgb(var(--ink-soft))]">
              Don't have an account?{' '}
              <Link to="/register" className="font-bold text-[rgb(var(--ink))] hover:text-[rgb(var(--ink))]">
                Register as Patient or Doctor
              </Link>
            </p>
            <p className="mt-3 text-[0.8125rem] text-[rgb(var(--ink-soft))]">
              <Link to="/privacy" className="hover:underline">Privacy Policy</Link>
              {' · '}
              <Link to="/terms" className="hover:underline">Terms &amp; Conditions</Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
