import React from 'react';
import { Link } from 'react-router-dom';

/** Any unknown address, including guesses like /admin or /.env, ends here. */
const NotFoundPage: React.FC = () => (
  <div className="min-h-[calc(100vh-4rem)] py-16 px-4 flex items-center justify-center">
    <div className="app-panel bg-white/95 max-w-md w-full p-8 rounded-lg border border-slate-200 text-center space-y-3">
      <p className="text-sm font-bold text-[rgb(var(--ink-soft))]">404</p>
      <h1 className="app-title">Page not found</h1>
      <p className="text-[0.8125rem] text-[rgb(var(--ink-soft))]">That address doesn't exist on MediScan.</p>
      <Link
        to="/"
        className="inline-block mt-2 bg-[rgb(var(--ink))] hover:bg-[rgb(var(--field-low))] py-2.5 px-4 rounded-lg text-white font-bold text-[0.8125rem]"
      >
        Go to the home page
      </Link>
    </div>
  </div>
);

export default NotFoundPage;
