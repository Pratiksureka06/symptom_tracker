import React, { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { LEGAL_DATE_LABEL } from './version';

/** Shared frame for the Privacy Policy and the Terms: readable width, plain type. */
export const LegalLayout: React.FC<{ title: string; intro: ReactNode; children: ReactNode }> = ({ title, intro, children }) => (
  <div className="min-h-[calc(100vh-4rem)] py-10 px-4">
    <article className="max-w-3xl mx-auto app-panel bg-white/95 p-6 sm:p-10 rounded-lg border border-slate-200">
      <header className="pb-6 border-b border-slate-100">
        <h1 className="app-title">{title}</h1>
        <p className="mt-1 text-[0.8125rem] text-[rgb(var(--ink-soft))]">Last updated {LEGAL_DATE_LABEL}</p>
        <div className="mt-4 text-sm text-slate-700 leading-relaxed">{intro}</div>
      </header>
      <div className="legal-body pt-2 text-sm text-slate-700 leading-relaxed">{children}</div>
      <footer className="mt-10 pt-6 border-t border-slate-100 text-[0.8125rem] text-[rgb(var(--ink-soft))] flex flex-wrap gap-4">
        <Link to="/privacy" className="font-bold text-[rgb(var(--ink))] hover:underline">Privacy Policy</Link>
        <Link to="/terms" className="font-bold text-[rgb(var(--ink))] hover:underline">Terms &amp; Conditions</Link>
        <Link to="/" className="hover:underline">Home</Link>
      </footer>
    </article>
  </div>
);

export const Section: React.FC<{ id?: string; title: string; children: ReactNode }> = ({ id, title, children }) => (
  <section id={id} className="mt-8 space-y-3">
    <h2 className="text-base font-bold text-slate-900">{title}</h2>
    {children}
  </section>
);

export const List: React.FC<{ children: ReactNode }> = ({ children }) => (
  <ul className="list-disc pl-5 space-y-1.5">{children}</ul>
);
