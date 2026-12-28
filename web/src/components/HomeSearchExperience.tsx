'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Suspense } from 'react';
import FisseExperience from '@/components/FisseExperience';
import SearchBox from '@/components/SearchBox';

export default function HomeSearchExperience() {
  const [activeTab, setActiveTab] = useState<'fisse' | 'professionals'>('fisse');

  useEffect(() => {
    const activateFisseFromHash = () => {
      if (window.location.hash === '#fisse') setActiveTab('fisse');
    };

    activateFisseFromHash();
    window.addEventListener('hashchange', activateFisseFromHash);
    return () => window.removeEventListener('hashchange', activateFisseFromHash);
  }, []);

  return (
    <section id="fisse" aria-label="Find help with Fisse or search professionals" className="mx-auto w-full max-w-[1200px]">
      <div className="relative rounded-[26px] border border-emerald-100 bg-white shadow-[0_18px_42px_-24px_rgba(0,80,45,0.3)] sm:rounded-[30px]">
        <div role="group" aria-label="Find help" className="grid grid-cols-3 rounded-t-[26px] border-b border-gray-100 bg-white px-3 py-2 sm:px-7 sm:py-3 sm:rounded-t-[30px]">
          <button
            type="button"
            aria-pressed={activeTab === 'fisse'}
            aria-controls="home-search-panel"
            onClick={() => setActiveTab('fisse')}
            className={`flex min-h-10 items-center justify-center gap-1 rounded-full px-1.5 text-center text-[11px] font-bold transition sm:min-h-11 sm:gap-2 sm:px-4 sm:text-sm ${activeTab === 'fisse' ? 'bg-brand-green text-white shadow-sm' : 'text-brand-black hover:bg-gray-50'}`}
          >
            <span aria-hidden="true">✦</span> Ask Fisse
            <span className={`hidden rounded-full px-1.5 py-0.5 text-[10px] font-bold sm:inline ${activeTab === 'fisse' ? 'bg-white/20 text-white' : 'bg-emerald-100 text-brand-green'}`}>AI</span>
          </button>
          <button
            type="button"
            aria-label="Find a professional"
            aria-pressed={activeTab === 'professionals'}
            aria-controls="home-search-panel"
            onClick={() => setActiveTab('professionals')}
            className={`flex min-h-10 items-center justify-center gap-1 border-x border-gray-200 px-1.5 text-center text-[11px] font-semibold transition sm:min-h-11 sm:gap-2 sm:px-4 sm:text-sm ${activeTab === 'professionals' ? 'bg-brand-green text-white shadow-sm' : 'text-brand-black hover:bg-gray-50'}`}
          >
            <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7" strokeWidth="2" /><path strokeLinecap="round" strokeWidth="2" d="m16 16 4 4" /></svg>
            <span className="sm:hidden">Professionals</span>
            <span className="hidden sm:inline">Find a professional</span>
          </button>
          <Link href="/shop" className="flex min-h-10 items-center justify-center gap-1 px-1.5 text-center text-[11px] font-semibold text-brand-black transition hover:bg-gray-50 sm:min-h-11 sm:gap-2 sm:px-4 sm:text-sm">
            <svg className="h-3.5 w-3.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 3h2l2.4 12.2a2 2 0 002 1.6h8.8a2 2 0 002-1.6L22 7H6" /><circle cx="10" cy="20" r="1" /><circle cx="18" cy="20" r="1" /></svg>
            Shop materials
          </Link>
        </div>
        <div id="home-search-panel" className="px-3 pb-2 pt-1 sm:px-6 sm:pb-3">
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
