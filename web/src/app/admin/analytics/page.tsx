'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';
import { getTradeLabel } from '@korrectng/shared';
import Cookies from 'js-cookie';

interface SearchCategory {
  _id: string;
  count: number;
  label?: string;
}

interface Analytics {
  topTrades: SearchCategory[];
  topLocations: SearchCategory[];
  totalSearches: number;
  topBookedProfessionals: { _id: string; name: string; count: number }[];
  topMerchants: { _id: string; name: string; count: number }[];
}

function SearchChart({
  title,
  description,
  items,
  labelFor,
  color,
  unit,
}: {
  title: string;
  description: string;
  items: SearchCategory[];
  labelFor: (value: string) => string;
  color: 'green' | 'orange' | 'blue' | 'purple';
  unit: string;
}) {
  const maxCount = Math.max(...items.map((item) => item.count), 1);
  const barColors = {
    green: 'bg-brand-green',
    orange: 'bg-brand-orange',
    blue: 'bg-blue-600',
    purple: 'bg-violet-600',
  };
  const barColor = barColors[color];

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="mb-6">
        <h2 className="text-lg font-bold text-slate-900">{title}</h2>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>

      {items.length > 0 ? (
        <ol className="space-y-5">
          {items.map((item, index) => {
            const width = item.count > 0 ? Math.max((item.count / maxCount) * 100, 2) : 0;
            const label = item.label || labelFor(item._id);

            return (
              <li key={item._id}>
                <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                  <span className="min-w-0 truncate font-medium text-slate-700">
                    <span className="mr-2 text-xs font-semibold text-slate-400">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    {label}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums text-slate-900">
                    {item.count.toLocaleString()}
                  </span>
                </div>
                <div
                  className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                  role="img"
                  aria-label={`${label}: ${item.count.toLocaleString()} ${unit}`}
                >
                  <div
                    className={`h-full rounded-full ${barColor} transition-[width] duration-700 ease-out`}
                    style={{ width: `${width}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ol>
      ) : (
        <div className="flex min-h-40 flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 text-center">
          <p className="text-sm font-semibold text-slate-700">No search data yet</p>
          <p className="mt-1 text-sm text-slate-500">Search activity will appear here as it comes in.</p>
        </div>
      )}
    </section>
  );
}

function MetricCard({
  label,
  value,
  detail,
  accent,
}: {
  label: string;
  value: string;
  detail: string;
  accent: 'green' | 'orange' | 'blue' | 'purple';
}) {
  const accentClasses = {
    green: 'bg-brand-green',
    orange: 'bg-brand-orange',
    blue: 'bg-blue-600',
    purple: 'bg-violet-600',
  };

  return (
    <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-500">{label}</p>
          <p className="mt-3 truncate text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {value}
          </p>
        </div>
        <span className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${accentClasses[accent]}`} aria-hidden="true" />
      </div>
      <p className="mt-3 text-xs text-slate-500">{detail}</p>
    </section>
  );
}

export default function AnalyticsPage() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const token = Cookies.get('token');
      const res = await apiFetch<Analytics>('/admin/analytics', { token });
      setAnalytics(res.data || null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load analytics.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics]);

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Loading analytics" aria-busy="true">
        <div className="h-9 w-56 animate-pulse rounded-lg bg-slate-200" />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((item) => (
            <div key={item} className="h-32 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
        <div className="grid gap-6 xl:grid-cols-2">
          {[0, 1].map((item) => (
            <div key={item} className="h-80 animate-pulse rounded-2xl bg-white" />
          ))}
        </div>
      </div>
    );
  }

  const trades = analytics?.topTrades ?? [];
  const locations = analytics?.topLocations ?? [];
  const bookedProfessionals = analytics?.topBookedProfessionals ?? [];
  const merchants = analytics?.topMerchants ?? [];
  const bookingChartItems = bookedProfessionals.map((professional) => ({
    _id: professional._id,
    label: professional.name,
    count: professional.count,
  }));
  const merchantChartItems = merchants.map((merchant) => ({
    _id: merchant._id,
    label: merchant.name,
    count: merchant.count,
  }));

  return (
    <div className="mx-auto max-w-7xl space-y-6 sm:space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-[0.18em] text-brand-green">
            Marketplace insights
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">Analytics</h1>
          <p className="mt-2 text-sm text-slate-500">
            See which services and locations people are searching for.
          </p>
        </div>
        <span className="w-fit rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">
          All-time data
        </span>
      </header>

      {error && (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700 sm:flex-row sm:items-center sm:justify-between"
        >
          <p>{error}</p>
          <button
            type="button"
            onClick={() => void fetchAnalytics()}
            className="w-fit rounded-lg bg-white px-3 py-2 font-semibold text-red-700 shadow-sm transition hover:bg-red-100"
          >
            Try again
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <MetricCard
          label="Total searches"
          value={(analytics?.totalSearches ?? 0).toLocaleString()}
          detail="Across all recorded search activity"
          accent="green"
        />
        <MetricCard
          label="Most requested service"
          value={trades[0] ? getTradeLabel(trades[0]._id) : '—'}
          detail={trades[0] ? `${trades[0].count.toLocaleString()} searches` : 'No service searches yet'}
          accent="orange"
        />
        <MetricCard
          label="Top location"
          value={locations[0]?._id || '—'}
          detail={
            locations[0]
              ? `${locations[0].count.toLocaleString()} searches`
              : 'No location searches yet'
          }
          accent="blue"
        />
        <MetricCard
          label="Most booked professional"
          value={bookedProfessionals[0]?.name || '—'}
          detail={
            bookedProfessionals[0]
              ? `${bookedProfessionals[0].count.toLocaleString()} accepted bookings`
              : 'No accepted bookings yet'
          }
          accent="purple"
        />
        <MetricCard
          label="Most sought-out merchant"
          value={merchants[0]?.name || '—'}
          detail={
            merchants[0]
              ? `${merchants[0].count.toLocaleString()} material orders`
              : 'No material orders yet'
          }
          accent="orange"
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <SearchChart
          title="Searches by service"
          description="The most requested professional services"
          items={trades}
          labelFor={getTradeLabel}
          color="green"
          unit="searches"
        />
        <SearchChart
          title="Searches by location"
          description="The locations with the highest search activity"
          items={locations}
          labelFor={(location) => location}
          color="orange"
          unit="searches"
        />
        <SearchChart
          title="Professionals by bookings"
          description="Accepted or completed bookings, including bookings later cancelled"
          items={bookingChartItems}
          labelFor={(professionalId) => professionalId}
          color="blue"
          unit="accepted bookings"
        />
        <SearchChart
          title="Merchants by material orders"
          description="Ranked by all recorded material orders"
          items={merchantChartItems}
          labelFor={(merchantId) => merchantId}
          color="purple"
          unit="material orders"
        />
      </div>
    </div>
  );
}
