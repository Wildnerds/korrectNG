'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { formatRating, getTradeLabel } from '@korrectng/shared';
import type { ArtisanProfile } from '@korrectng/shared';

interface Props {
  artisans: ArtisanProfile[];
}

type FeaturedFilter = 'featured' | 'rated' | 'reviews' | 'experts' | 'location';

const FILTERS: Array<{ value: FeaturedFilter; label: string; icon: 'grid' | 'bolt' | 'star' | 'briefcase' | 'globe' }> = [
  { value: 'featured', label: 'All Categories', icon: 'grid' },
  { value: 'rated', label: 'Top Rated', icon: 'bolt' },
  { value: 'reviews', label: 'Most Reviewed', icon: 'star' },
  { value: 'experts', label: 'Experts', icon: 'briefcase' },
  { value: 'location', label: 'Global Talent', icon: 'globe' },
];

const reviewCountFormatter = new Intl.NumberFormat('en', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

function getArtisanImage(artisan: ArtisanProfile) {
  const avatar = typeof artisan.user === 'object' ? artisan.user?.avatar : undefined;
  return avatar || artisan.galleryImages?.[0]?.url;
}

function FilterIcon({ icon }: { icon: (typeof FILTERS)[number]['icon'] }) {
  if (icon === 'star') {
    return <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z" />;
  }
  if (icon === 'bolt') {
    return <path d="M13 2 4 14h6l-1 8 11-13h-7l1-7Z" />;
  }
  if (icon === 'briefcase') {
    return (
      <>
        <rect x="3" y="7" width="18" height="14" rx="2" />
        <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m-13 5h18m-11 0v2h4v-2" />
      </>
    );
  }
  if (icon === 'globe') {
    return (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M3 12h18M12 3a15 15 0 0 1 0 18m0-18a15 15 0 0 0 0 18" />
      </>
    );
  }
  return (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="14" y="14" width="7" height="7" rx="1" />
    </>
  );
}

function FeaturedArtisanCard({ artisan }: { artisan: ArtisanProfile }) {
  const image = getArtisanImage(artisan);

  return (
    <Link
      href={`/artisan/${artisan.slug}`}
      className="group block overflow-hidden rounded-2xl border border-white bg-white shadow-lg shadow-emerald-950/10 transition duration-200 hover:-translate-y-1 hover:shadow-xl hover:shadow-emerald-950/15"
    >
      <div className="relative h-44 bg-gradient-to-br from-brand-green to-brand-green-dark sm:h-48">
        {image ? (
          <Image
            src={image}
            alt={artisan.businessName}
            width={800}
            height={450}
            unoptimized
            className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full items-center justify-center px-6 text-center text-white">
            <span className="text-5xl" aria-hidden="true">
              {artisan.trade === 'electrician' ? '⚡' :
                artisan.trade === 'plumber' ? '🔧' :
                  artisan.trade === 'ac-tech' ? '❄️' :
                    artisan.trade === 'mechanic' ? '🔩' : '✦'}
            </span>
          </div>
        )}
        {artisan.verificationStatus === 'approved' && (
          <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-brand-green px-3 py-1.5 text-xs font-bold text-white shadow-md">
            <span aria-hidden="true">✓</span> Verified
          </span>
        )}
      </div>

      <div className="p-4">
        <h3 className="truncate text-lg font-extrabold text-brand-black group-hover:text-brand-green">
          {artisan.businessName}
        </h3>
        <p className="mt-1 flex min-w-0 items-center gap-1.5 truncate text-sm text-brand-gray">
          <span className="shrink-0 text-brand-green" aria-hidden="true">✦</span>
          <span className="truncate">{getTradeLabel(artisan.trade)} · {artisan.location}</span>
        </p>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-gray-100 pt-3 text-xs text-brand-gray sm:text-sm">
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <span className="text-lg leading-none text-amber-500" aria-hidden="true">★</span>
            <span className="truncate">
              {formatRating(artisan.averageRating)} ({reviewCountFormatter.format(artisan.totalReviews)} reviews)
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 border-l border-gray-200 pl-3">
            <svg className="h-4 w-4 text-brand-gray" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
              <rect x="3" y="5" width="18" height="16" rx="2" />
              <path d="M16 3v4M8 3v4M3 10h18" />
            </svg>
            {artisan.yearsOfExperience} years exp.
          </span>
        </div>
      </div>
    </Link>
  );
}

export default function FeaturedProfessionalsSection({ artisans }: Props) {
  const [selectedFilter, setSelectedFilter] = useState<FeaturedFilter>('featured');
  const visibleArtisans = useMemo(() => {
    const sorted = [...artisans];
    if (selectedFilter === 'rated') {
      return sorted.sort((a, b) => b.averageRating - a.averageRating || b.totalReviews - a.totalReviews);
    }
    if (selectedFilter === 'reviews') {
      return sorted.sort((a, b) => b.totalReviews - a.totalReviews || b.averageRating - a.averageRating);
    }
    if (selectedFilter === 'experts') {
      return sorted.sort((a, b) => b.yearsOfExperience - a.yearsOfExperience || b.averageRating - a.averageRating);
    }
    if (selectedFilter === 'location') {
      return sorted.sort((a, b) => a.location.localeCompare(b.location) || b.averageRating - a.averageRating);
    }
    return sorted;
  }, [artisans, selectedFilter]);

  return (
    <section className="relative isolate overflow-hidden bg-gradient-to-br from-white via-emerald-50 to-[#e1fff0] py-12 sm:py-16">
      <div className="pointer-events-none absolute -left-40 top-12 h-96 w-96 rounded-full bg-emerald-200/50 blur-3xl" />
      <div className="pointer-events-none absolute -right-36 top-8 h-[32rem] w-[32rem] rounded-full bg-emerald-100/70 blur-3xl" />
      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <header className="mx-auto max-w-4xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-100 px-4 py-2 text-sm font-bold text-emerald-950">
            <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-green text-sm text-white" aria-hidden="true">✓</span>
            Trusted Talent. Real Results.
          </span>
          <h2 className="mt-4 text-3xl font-extrabold tracking-tight text-brand-black sm:text-4xl lg:text-5xl">
            Featured <span className="text-brand-green">Verified</span> Professionals
          </h2>
          <p className="mx-auto mt-3 max-w-3xl text-base text-brand-gray sm:text-lg">
            Connect with top-rated professionals, handpicked and verified for your success.
          </p>
        </header>

        <div className="mt-7 flex justify-center">
          <div role="group" aria-label="Sort featured professionals" className="no-scrollbar flex max-w-full gap-2 overflow-x-auto px-1 pb-2">
            {FILTERS.map((filter) => (
              <button
                key={filter.value}
                type="button"
                aria-pressed={selectedFilter === filter.value}
                onClick={() => setSelectedFilter(filter.value)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold shadow-sm transition ${
                  selectedFilter === filter.value
                    ? 'border-brand-green bg-brand-green text-white shadow-emerald-700/20'
                    : 'border-emerald-100 bg-white/80 text-brand-gray hover:border-emerald-300 hover:text-brand-green'
                }`}
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <FilterIcon icon={filter.icon} />
                </svg>
                {filter.label}
              </button>
            ))}
          </div>
        </div>

        {visibleArtisans.length > 0 ? (
          <div className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {visibleArtisans.map((artisan) => (
              <FeaturedArtisanCard key={artisan._id} artisan={artisan} />
            ))}
          </div>
        ) : (
          <p className="mt-6 rounded-2xl border border-emerald-100 bg-white/80 px-5 py-10 text-center text-brand-gray">
            Featured professionals will appear here once they are available.
          </p>
        )}

        <div className="mt-8 flex items-center justify-center gap-4 sm:mt-10">
          <span className="hidden h-px flex-1 max-w-48 bg-emerald-300 sm:block" />
          <Link
            href="/search"
            className="inline-flex items-center gap-3 rounded-full bg-brand-green px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-emerald-900/15 transition hover:-translate-y-0.5 hover:bg-brand-green-dark sm:px-8"
          >
            View All Professionals
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14m-7-7 7 7-7 7" />
            </svg>
          </Link>
          <span className="hidden h-px flex-1 max-w-48 bg-emerald-300 sm:block" />
        </div>
      </div>
    </section>
  );
}
