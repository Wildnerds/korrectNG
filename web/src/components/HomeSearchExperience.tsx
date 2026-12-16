'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Suspense } from 'react';
import FisseExperience from '@/components/FisseExperience';
import SearchBox from '@/components/SearchBox';

export default function HomeSearchExperience() {
  const [activeTab, setActiveTab] = useState<'fisse' | 'professionals'>('professionals');

  useEffect(() => {
    const activateFisseFromHash = () => {
      if (window.location.hash === '#fisse') setActiveTab('fisse');
    };

    activateFisseFromHash();
    window.addEventListener('hashchange', activateFisseFromHash);
    return () => window.removeEventListener('hashchange', activateFisseFromHash);
  }, []);

  return (
    <section id="fisse" aria-label="Find help with Fisse or search professionals" className="mx-auto w-full max-w-5xl">
      <div className="relative rounded-2xl border border-white/60 bg-white shadow-[0_18px_48px_-20px_rgba(0,35,20,0.55)]">
        <div role="group" aria-label="Find help" className="grid grid-cols-3 rounded-t-2xl border-b border-gray-100 bg-white px-1.5 py-1.5 sm:px-3">
          <button
            type="button"
            aria-pressed={activeTab === 'fisse'}
            aria-controls="home-search-panel"
            onClick={() => setActiveTab('fisse')}
            className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-1 text-center text-[11px] font-bold transition sm:gap-2 sm:text-sm ${activeTab === 'fisse' ? 'bg-emerald-50 text-brand-green' : 'text-brand-black hover:bg-gray-50'}`}
          >
            <span aria-hidden="true">✦</span> Ask Fisse
          </button>
          <button
            type="button"
            aria-label="Find a professional"
            aria-pressed={activeTab === 'professionals'}
            aria-controls="home-search-panel"
            onClick={() => setActiveTab('professionals')}
            className={`flex min-h-10 items-center justify-center gap-1 rounded-lg px-1 text-center text-[11px] font-semibold transition sm:gap-2 sm:text-sm ${activeTab === 'professionals' ? 'bg-emerald-50 text-brand-green' : 'text-brand-black hover:bg-gray-50'}`}
          >
            <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" strokeWidth="2" /><path strokeLinecap="round" strokeWidth="2" d="m16 16 4 4" /></svg>
            <span className="sm:hidden">Professionals</span>
            <span className="hidden sm:inline">Find a professional</span>
          </button>
          <Link href="/shop" className="flex min-h-10 items-center justify-center gap-1 rounded-lg px-1 text-center text-[11px] font-semibold text-brand-black transition hover:bg-gray-50 sm:gap-2 sm:text-sm">
            <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l2.4 12.2a2 2 0 002 1.6h8.8a2 2 0 002-1.6L22 7H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
            Shop materials
          </Link>
        </div>
        <div id="home-search-panel" className="px-2 pb-2 sm:px-3 sm:pb-3">
          {activeTab === 'fisse' ? (
            <FisseExperience dense />
          ) : (
            <Suspense fallback={<div className="h-40 animate-pulse rounded-2xl bg-gray-100" />}>
              <SearchBox variant="compact" />
            </Suspense>
          )}
        </div>
      </div>
    </section>
  );
}
