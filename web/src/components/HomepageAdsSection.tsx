'use client';

import { useEffect, useState } from 'react';
import type { MouseEvent } from 'react';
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

const visitorIdStorageKey = 'korrectng-ad-visitor-id';

function getVisitorId() {
  const savedId = sessionStorage.getItem(visitorIdStorageKey);
  if (savedId) return savedId;

  const visitorId = crypto.randomUUID();
  sessionStorage.setItem(visitorIdStorageKey, visitorId);
  return visitorId;
}

function clickUrl(adId: string, visitorId?: string) {
  const query = visitorId ? `?visitorId=${encodeURIComponent(visitorId)}` : '';
  return `${API_BASE_URL}/ads/${encodeURIComponent(adId)}/click${query}`;
}

export function HomepageAdCard({
  ad,
  preview = false,
  previewMode = 'desktop',
  visitorId,
}: {
  ad: HomepageAd;
  preview?: boolean;
  previewMode?: 'mobile' | 'desktop';
  visitorId?: string;
}) {
  const [previewImageFailed, setPreviewImageFailed] = useState(false);
  useEffect(() => {
    setPreviewImageFailed(false);
  }, [ad.imageUrl]);

  const visibleTitle = ad.title.trim().toLowerCase() === 'click to view' ? '' : ad.title;
  const content = (
    <>
      <div className="relative aspect-[16/8] overflow-hidden bg-emerald-50">
        {ad.imageUrl ? (
          preview ? (
            previewImageFailed ? (
              <div className="flex h-full items-center justify-center px-4 text-center text-sm text-red-700">
                The selected image could not be loaded. Try uploading it again.
              </div>
            ) : (
              // Local blob URLs should be rendered by the browser without Next.js image handling.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={ad.imageUrl}
                alt={ad.altText}
                onError={() => setPreviewImageFailed(true)}
                className="absolute inset-0 h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
            )
          ) : (
            <Image
              src={ad.imageUrl}
              alt={ad.altText}
              fill
              sizes="(max-width: 768px) 100vw, 33vw"
              unoptimized
              className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
            />
          )
        ) : (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Ad image preview
          </div>
        )}
      </div>
      <div
        className={`flex items-center justify-between gap-4 ${
          preview ? (previewMode === 'mobile' ? 'p-4' : 'p-5') : 'p-4 sm:p-5'
        }`}
      >
        <div className="min-w-0">
          {visibleTitle && <h3 className="truncate text-lg font-bold text-brand-black">{visibleTitle}</h3>}
          {ad.description && (
            <p className="mt-1 line-clamp-2 text-sm text-brand-gray">{ad.description}</p>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-brand-green px-4 py-2 text-sm font-semibold text-white transition group-hover:bg-emerald-800">
          {ad.buttonLabel || 'Learn more'}
        </span>
      </div>
    </>
  );

  const cardClassName =
    'group overflow-hidden rounded-2xl border border-emerald-100 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg';

  if (preview) {
    return <article className={cardClassName}>{content}</article>;
  }

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    const activeVisitorId = visitorId || getVisitorId();
    event.currentTarget.href = clickUrl(ad._id, activeVisitorId);
  };

  return (
    <article data-ad-campaign-id={ad._id} className={cardClassName}>
      <a
        href={clickUrl(ad._id, visitorId)}
        onClick={handleClick}
        target="_blank"
        rel="noopener noreferrer sponsored"
        aria-label={`${visibleTitle ? `${visibleTitle}, ` : ''}Sponsored promotion. Opens in a new tab.`}
        className="block h-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green"
      >
        {content}
      </a>
    </article>
  );
}

export default function HomepageAdsSection({ ads }: { ads: HomepageAd[] }) {
  const [visitorId, setVisitorId] = useState('');

  useEffect(() => {
    setVisitorId(getVisitorId());
  }, []);

  useEffect(() => {
    if (!ads.length || !visitorId || typeof IntersectionObserver === 'undefined') return;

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
          void apiFetch(`/ads/${encodeURIComponent(adId)}/impression`, {
            method: 'POST',
            body: JSON.stringify({ visitorId }),
          }).catch((error) => {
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
  }, [ads, visitorId]);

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

        <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
          {ads.slice(0, 3).map((ad) => (
            <HomepageAdCard key={ad._id} ad={ad} visitorId={visitorId} />
          ))}
        </div>
      </div>
    </section>
  );
}
