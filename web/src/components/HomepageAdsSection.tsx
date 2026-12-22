'use client';

import { useEffect } from 'react';
import Image from 'next/image';
import { apiFetch, API_BASE_URL } from '@/lib/api';

export interface HomepageAd {
  _id: string;
  title: string;
  description?: string;
  imageUrl: string;
  altText: string;
  buttonLabel: string;
}

export default function HomepageAdsSection({ ads }: { ads: HomepageAd[] }) {
  useEffect(() => {
    if (!ads.length || typeof IntersectionObserver === 'undefined') return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;

          const adId = (entry.target as HTMLElement).dataset.adCampaignId;
          if (!adId) return;

          const storageKey = `korrectng-ad-impression-${adId}`;
          if (sessionStorage.getItem(storageKey)) {
            observer.unobserve(entry.target);
            return;
          }

          sessionStorage.setItem(storageKey, 'counted');
          void apiFetch(`/ads/${encodeURIComponent(adId)}/impression`, { method: 'POST' }).catch((error) => {
            sessionStorage.removeItem(storageKey);
            console.error('Could not record ad impression.', error);
          });
          observer.unobserve(entry.target);
        });
      },
      { threshold: 0.5 }
    );

    document.querySelectorAll<HTMLElement>('[data-ad-campaign-id]').forEach((ad) => observer.observe(ad));
    return () => observer.disconnect();
  }, [ads]);

  if (!ads.length) return null;

  return (
    <section aria-labelledby="homepage-ads-title" className="bg-white py-8 sm:py-12">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-5 flex items-end justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Sponsored</p>
            <h2 id="homepage-ads-title" className="mt-1 text-2xl font-extrabold text-brand-black sm:text-3xl">
              Featured offers
            </h2>
          </div>
          <span className="hidden text-xs text-brand-gray sm:inline">Partner promotions</span>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
          {ads.map((ad) => (
            <article
              key={ad._id}
              data-ad-campaign-id={ad._id}
              className="group overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg"
            >
              <a
                href={`${API_BASE_URL}/ads/${encodeURIComponent(ad._id)}/click`}
                target="_blank"
                rel="noopener noreferrer sponsored"
                aria-label={`${ad.title}, sponsored promotion. Opens in a new tab.`}
                className="block h-full"
              >
                <div className="relative aspect-[16/8] overflow-hidden bg-emerald-50">
                  <Image
                    src={ad.imageUrl}
                    alt={ad.altText}
                    fill
                    sizes="(max-width: 768px) 100vw, 50vw"
                    unoptimized
                    className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                </div>
                <div className="flex items-center justify-between gap-4 p-4 sm:p-5">
                  <div className="min-w-0">
                    <h3 className="truncate text-lg font-bold text-brand-black">{ad.title}</h3>
                    {ad.description && (
                      <p className="mt-1 line-clamp-2 text-sm text-brand-gray">{ad.description}</p>
                    )}
                  </div>
                  <span className="shrink-0 rounded-full bg-brand-green px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-emerald-800">
                    {ad.buttonLabel}
                  </span>
                </div>
              </a>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
