'use client';

import { ChangeEvent, FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import Cookies from 'js-cookie';
import { apiFetch } from '@/lib/api';
import { HomepageAdCard } from '@/components/HomepageAdsSection';
import type { HomepageAd } from '@/components/HomepageAdsSection';

type AdStatus = 'draft' | 'active' | 'paused' | 'archived';
type PreviewMode = 'mobile' | 'desktop';

interface DateRange {
  from: string;
  to: string;
}

interface AdReportMetrics {
  impressions: number;
  clicks: number;
  uniqueViews: number;
  uniqueClicks: number;
  clickThroughRate: number;
}

interface AdReport {
  from: string;
  to: string;
  summary: AdReportMetrics;
  daily: Array<{
    date: string;
    impressions: number;
    clicks: number;
    uniqueViews: number;
    uniqueClicks: number;
  }>;
  campaigns: Array<{
    campaignId: string;
    campaignName: string;
    impressions: number;
    clicks: number;
    uniqueViews: number;
    uniqueClicks: number;
  }>;
}

interface AdCampaign {
  _id: string;
  campaignName: string;
  title: string;
  description?: string;
  imageUrl: string;
  imagePublicId?: string;
  altText: string;
  destinationUrl: string;
  buttonLabel: string;
  status: AdStatus;
  startsAt?: string;
  endsAt?: string;
  impressions: number;
  clicks: number;
  clickThroughRate: number;
  createdAt: string;
}

interface CampaignForm {
  campaignName: string;
  title: string;
  description: string;
  imageUrl: string;
  imagePublicId: string;
  altText: string;
  destinationUrl: string;
  buttonLabel: string;
  status: AdStatus;
  startsAt: string;
  endsAt: string;
}

interface UploadedImage {
  url: string;
  publicId: string;
}

interface HomepageAdsSettings {
  homepageAdsEnabled: boolean;
}

const emptyForm: CampaignForm = {
  campaignName: '',
  title: '',
  description: '',
  imageUrl: '',
  imagePublicId: '',
  altText: '',
  destinationUrl: '',
  buttonLabel: 'Learn more',
  status: 'active',
  startsAt: '',
  endsAt: '',
};

function toDateTimeInput(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function formatDate(value?: string) {
  if (!value) return 'No limit';
  return new Date(value).toLocaleString();
}

function statusClass(status: AdStatus) {
  switch (status) {
    case 'active':
      return 'bg-emerald-100 text-emerald-800';
    case 'paused':
      return 'bg-amber-100 text-amber-800';
    case 'archived':
      return 'bg-slate-200 text-slate-600';
    default:
      return 'bg-blue-100 text-blue-800';
  }
}

function defaultReportRange(): DateRange {
  const end = new Date();
  end.setUTCHours(0, 0, 0, 0);
  const start = new Date(end.getTime() - 29 * 86_400_000);
  return {
    from: start.toISOString().slice(0, 10),
    to: end.toISOString().slice(0, 10),
  };
}

function isValidReportRange(range: DateRange) {
  if (!range.from || !range.to || range.from > range.to) return false;
  const days = (Date.parse(range.to) - Date.parse(range.from)) / 86_400_000;
  return days >= 0 && days <= 364;
}

export default function AdminAdsPage() {
  const [campaigns, setCampaigns] = useState<AdCampaign[]>([]);
  const [form, setForm] = useState<CampaignForm>(emptyForm);
  const [localImagePreviewUrl, setLocalImagePreviewUrl] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [previewMode, setPreviewMode] = useState<PreviewMode>('desktop');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');
  const [dateRange, setDateRange] = useState<DateRange>(defaultReportRange);
  const [appliedDateRange, setAppliedDateRange] = useState(dateRange);
  const [report, setReport] = useState<AdReport | null>(null);
  const [reportLoading, setReportLoading] = useState(true);
  const [reportError, setReportError] = useState('');
  const [homepageAdsEnabled, setHomepageAdsEnabled] = useState<boolean | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(true);
  const [settingsSaving, setSettingsSaving] = useState(false);
  const [settingsError, setSettingsError] = useState('');
  const imageInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!localImagePreviewUrl) return;
    return () => URL.revokeObjectURL(localImagePreviewUrl);
  }, [localImagePreviewUrl]);

  const fetchCampaigns = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<AdCampaign[]>('/ads/admin', { token: Cookies.get('token') });
      setCampaigns(response.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load ad campaigns.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchCampaigns();
  }, [fetchCampaigns]);

  const fetchHomepageAdsSettings = useCallback(async () => {
    setSettingsLoading(true);
    setSettingsError('');
    try {
      const response = await apiFetch<HomepageAdsSettings>('/ads/admin/settings', {
        token: Cookies.get('token'),
      });
      if (typeof response.data?.homepageAdsEnabled !== 'boolean') {
        throw new Error('The homepage ads setting was not returned.');
      }
      setHomepageAdsEnabled(response.data.homepageAdsEnabled);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not load the homepage ads setting.');
    } finally {
      setSettingsLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchHomepageAdsSettings();
  }, [fetchHomepageAdsSettings]);

  const fetchReport = useCallback(async (from: string, to: string) => {
    setReportLoading(true);
    setReportError('');
    try {
      const response = await apiFetch<AdReport>(
        `/ads/admin/reports?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`,
        { token: Cookies.get('token') }
      );
      setReport(response.data || null);
    } catch (err) {
      setReportError(err instanceof Error ? err.message : 'Could not load ad performance reports.');
    } finally {
      setReportLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchReport(appliedDateRange.from, appliedDateRange.to);
  }, [appliedDateRange, fetchReport]);

  const updateForm = (field: keyof CampaignForm, value: string) => {
    setForm((current) => ({ ...current, [field]: value }));
  };

  const uploadImage = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Choose a PNG, JPG, or WebP image.');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('The image must be 5 MB or smaller.');
      return;
    }

    setLocalImagePreviewUrl(URL.createObjectURL(file));
    setUploading(true);
    setError('');
    try {
      const payload = new FormData();
      payload.append('image', file);
      payload.append('folder', 'ads');
      const response = await apiFetch<UploadedImage>('/upload/single', {
        method: 'POST',
        body: payload,
        token: Cookies.get('token'),
      });
      const uploadedImage = response.data;
      if (!uploadedImage?.url || !uploadedImage.publicId) {
        throw new Error('The image upload did not return a usable image.');
      }

      setForm((current) => ({
        ...current,
        imageUrl: uploadedImage.url,
        imagePublicId: uploadedImage.publicId,
        altText: current.altText || file.name.replace(/\.[^.]+$/, ''),
      }));
      setLocalImagePreviewUrl(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the image.');
      setLocalImagePreviewUrl(null);
    } finally {
      setUploading(false);
    }
  };

  const resetForm = () => {
    setForm(emptyForm);
    setLocalImagePreviewUrl(null);
    setEditingId(null);
    setError('');
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form.imageUrl) {
      setError('Upload an ad image before saving.');
      return;
    }

    setSaving(true);
    setError('');
    const payload = {
      ...form,
      description: form.description.trim() || undefined,
      imagePublicId: form.imagePublicId || undefined,
      startsAt: form.startsAt ? new Date(form.startsAt).toISOString() : null,
      endsAt: form.endsAt ? new Date(form.endsAt).toISOString() : null,
    };

    try {
      await apiFetch<AdCampaign>(editingId ? `/ads/admin/${editingId}` : '/ads/admin', {
        method: editingId ? 'PATCH' : 'POST',
        body: JSON.stringify(payload),
        token: Cookies.get('token'),
      });
      resetForm();
      await fetchCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this ad campaign.');
    } finally {
      setSaving(false);
    }
  };

  const editCampaign = (campaign: AdCampaign) => {
    setLocalImagePreviewUrl(null);
    setEditingId(campaign._id);
    setForm({
      campaignName: campaign.campaignName,
      title: campaign.title,
      description: campaign.description || '',
      imageUrl: campaign.imageUrl,
      imagePublicId: campaign.imagePublicId || '',
      altText: campaign.altText,
      destinationUrl: campaign.destinationUrl,
      buttonLabel: campaign.buttonLabel,
      status: campaign.status,
      startsAt: toDateTimeInput(campaign.startsAt),
      endsAt: toDateTimeInput(campaign.endsAt),
    });
    setError('');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const setCampaignStatus = async (campaign: AdCampaign, status: AdStatus) => {
    setError('');
    try {
      await apiFetch(`/ads/admin/${campaign._id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
        token: Cookies.get('token'),
      });
      await fetchCampaigns();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update the campaign status.');
    }
  };

  const toggleHomepageAds = async () => {
    if (homepageAdsEnabled === null) return;

    setSettingsSaving(true);
    setSettingsError('');
    try {
      const response = await apiFetch<HomepageAdsSettings>('/ads/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ homepageAdsEnabled: !homepageAdsEnabled }),
        token: Cookies.get('token'),
      });
      if (typeof response.data?.homepageAdsEnabled !== 'boolean') {
        throw new Error('The updated homepage ads setting was not returned.');
      }
      setHomepageAdsEnabled(response.data.homepageAdsEnabled);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : 'Could not update the homepage ads setting.');
    } finally {
      setSettingsSaving(false);
    }
  };

  const totalImpressions = campaigns.reduce((total, campaign) => total + campaign.impressions, 0);
  const totalClicks = campaigns.reduce((total, campaign) => total + campaign.clicks, 0);
  const overallCtr = totalImpressions ? (totalClicks / totalImpressions) * 100 : 0;
  const now = Date.now();
  const activeCampaigns = campaigns.filter(
    (campaign) =>
      campaign.status === 'active' &&
      (!campaign.startsAt || new Date(campaign.startsAt).getTime() <= now) &&
      (!campaign.endsAt || new Date(campaign.endsAt).getTime() > now)
  ).length;
  const reportMaxActivity = Math.max(
    1,
    ...(report?.daily || []).map((day) => Math.max(day.impressions, day.clicks))
  );
  const previewImageUrl = localImagePreviewUrl || form.imageUrl;
  const previewAd: HomepageAd = {
    _id: 'preview',
    title: form.title,
    description: form.description,
    imageUrl: previewImageUrl,
    altText: form.altText || 'Ad image preview',
    buttonLabel: form.buttonLabel,
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Marketing</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900 sm:text-3xl">Ads & promotions</h1>
        <p className="mt-2 max-w-3xl text-sm text-slate-600">
          Publish image campaigns on the homepage and track impressions, clicks, and click-through rate.
          Paid profile promotion can be added as a separate flow later.
        </p>
      </header>

      {error && (
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <section className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-lg font-bold text-slate-900">Homepage ads</h2>
            <span
              className={`rounded-full px-3 py-1 text-xs font-bold ${
                homepageAdsEnabled
                  ? 'bg-emerald-100 text-emerald-800'
                  : homepageAdsEnabled === false
                    ? 'bg-slate-100 text-slate-600'
                    : 'bg-amber-100 text-amber-800'
              }`}
            >
              {homepageAdsEnabled === null ? 'Status unavailable' : homepageAdsEnabled ? 'On' : 'Off'}
            </span>
          </div>
          <p id="homepage-ads-switch-description" className="mt-1 max-w-2xl text-sm text-slate-600">
            Turn off all homepage ads without changing individual campaign statuses or schedules.
          </p>
          {settingsError && (
            <p role="alert" className="mt-2 text-sm text-red-600">{settingsError}</p>
          )}
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={homepageAdsEnabled === true}
          aria-label="Show ads on the homepage"
          aria-describedby="homepage-ads-switch-description"
          disabled={settingsLoading || settingsSaving || homepageAdsEnabled === null}
          onClick={() => void toggleHomepageAds()}
          className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-green disabled:cursor-not-allowed disabled:opacity-60 ${
            homepageAdsEnabled ? 'bg-brand-green' : 'bg-slate-300'
          }`}
        >
          <span className="sr-only">
            {settingsSaving ? 'Updating homepage ads' : homepageAdsEnabled ? 'Ads are on' : 'Ads are off'}
          </span>
          <span
            aria-hidden="true"
            className={`inline-block h-6 w-6 rounded-full bg-white shadow transition-transform ${
              homepageAdsEnabled ? 'translate-x-7' : 'translate-x-1'
            }`}
          />
        </button>
      </section>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: 'Active campaigns', value: activeCampaigns.toLocaleString() },
          { label: 'Total impressions', value: totalImpressions.toLocaleString() },
          { label: 'Total clicks', value: totalClicks.toLocaleString() },
          { label: 'Overall CTR', value: `${overallCtr.toFixed(2)}%` },
        ].map((metric) => (
          <section key={metric.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
            <p className="text-sm font-medium text-slate-500">{metric.label}</p>
            <p className="mt-3 text-3xl font-bold tabular-nums text-slate-900">{metric.value}</p>
          </section>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-7">
        <div className="mb-6 flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {editingId ? 'Edit campaign' : 'Create homepage ad'}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Active campaigns appear in the Sponsored section when the homepage ads switch is on.
            </p>
          </div>
          {editingId && (
            <button type="button" onClick={resetForm} className="text-sm font-semibold text-slate-600 hover:text-slate-900">
              Cancel editing
            </button>
          )}
        </div>

        <form onSubmit={handleSubmit} className="grid gap-5 lg:grid-cols-2">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Campaign name</span>
            <input
              required
              maxLength={100}
              value={form.campaignName}
              onChange={(event) => updateForm('campaignName', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              placeholder="Campaign tracking name"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Headline</span>
            <input
              required
              maxLength={120}
              value={form.title}
              onChange={(event) => updateForm('title', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              placeholder="What should customers see?"
            />
          </label>

          <label className="block lg:col-span-2">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Description (optional)</span>
            <textarea
              rows={2}
              maxLength={300}
              value={form.description}
              onChange={(event) => updateForm('description', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              placeholder="A short message shown beside the ad"
            />
          </label>

          <div className="lg:col-span-2">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Ad image</span>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              {previewImageUrl ? (
                <div
                  role="img"
                  aria-label={form.altText || 'Ad image preview'}
                  className="relative aspect-[16/8] w-full overflow-hidden rounded-xl bg-cover bg-center bg-slate-100 sm:w-64"
                  style={{ backgroundImage: `url("${previewImageUrl}")` }}
                >
                  {uploading && (
                    <span className="absolute bottom-2 right-2 rounded-full bg-slate-900/75 px-2.5 py-1 text-xs font-semibold text-white">
                      Uploading…
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex aspect-[16/8] w-full items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 text-sm text-slate-500 sm:w-64">
                  Image preview
                </div>
              )}
              <div>
                <input
                  ref={imageInput}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={uploadImage}
                  className="sr-only"
                  aria-label="Upload ad image"
                />
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => imageInput.current?.click()}
                  className="rounded-lg bg-emerald-50 px-4 py-2.5 text-sm font-semibold text-brand-green transition hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {uploading ? 'Uploading image…' : form.imageUrl ? 'Replace image' : 'Upload image'}
                </button>
                <p className="mt-2 text-xs text-slate-500">PNG, JPG, or WebP. Maximum file size: 5 MB.</p>
              </div>
            </div>
          </div>

          <section className="rounded-xl border border-slate-200 bg-slate-50 p-4 lg:col-span-2">
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-800">Live ad preview</h3>
                <p className="mt-1 text-xs text-slate-500">Preview the sponsored card at common screen sizes.</p>
              </div>
              <div className="inline-flex w-fit rounded-lg bg-white p-1 shadow-sm" aria-label="Preview size">
                {(['mobile', 'desktop'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={previewMode === mode}
                    onClick={() => setPreviewMode(mode)}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold capitalize transition ${
                      previewMode === mode ? 'bg-brand-green text-white' : 'text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>
            <div className="rounded-xl bg-white p-4 shadow-inner sm:p-6">
              <div className={`mx-auto transition-all ${previewMode === 'mobile' ? 'max-w-[360px]' : 'max-w-[420px]'}`}>
                <p className="mb-1 text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Sponsored</p>
                <h4 className="mb-4 text-xl font-extrabold text-brand-black">Featured offers</h4>
                <HomepageAdCard ad={previewAd} preview previewMode={previewMode} />
              </div>
            </div>
          </section>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Image description (alt text)</span>
            <input
              required
              maxLength={180}
              value={form.altText}
              onChange={(event) => updateForm('altText', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              placeholder="Describe the image for accessibility"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Button label</span>
            <input
              required
              maxLength={40}
              value={form.buttonLabel}
              onChange={(event) => updateForm('buttonLabel', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
            />
          </label>

          <label className="block lg:col-span-2">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Destination URL</span>
            <input
              required
              type="url"
              value={form.destinationUrl}
              onChange={(event) => updateForm('destinationUrl', event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              placeholder="https://example.com/offer"
            />
          </label>

          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold text-slate-700">Campaign status</span>
            <select
              value={form.status}
              onChange={(event) => updateForm('status', event.target.value as AdStatus)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
            >
              <option value="active">Active — show on homepage</option>
              <option value="draft">Draft — do not show</option>
              <option value="paused">Paused — do not show</option>
              <option value="archived">Archived — do not show</option>
            </select>
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Starts at (optional)</span>
              <input
                type="datetime-local"
                value={form.startsAt}
                onChange={(event) => updateForm('startsAt', event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <label className="block">
              <span className="mb-1.5 block text-sm font-semibold text-slate-700">Ends at (optional)</span>
              <input
                type="datetime-local"
                value={form.endsAt}
                onChange={(event) => updateForm('endsAt', event.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              />
            </label>
          </div>

          <div className="flex items-center gap-3 lg:col-span-2">
            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-lg bg-brand-green px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Publish campaign'}
            </button>
            {!editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="rounded-lg px-4 py-2.5 text-sm font-semibold text-slate-600 transition hover:bg-slate-100"
              >
                Clear
              </button>
            )}
          </div>
        </form>
      </section>

      <section className="space-y-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-end xl:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-orange">Performance</p>
            <h2 className="mt-1 text-xl font-bold text-slate-900">Date-filtered ad report</h2>
            <p className="mt-1 max-w-2xl text-sm text-slate-500">
              Compare views, clicks, and unique browser sessions. Report dates use UTC.
            </p>
            <p className="mt-1 max-w-2xl text-xs text-slate-400">
              Date-based reporting starts with this update; earlier activity remains in all-time campaign totals.
            </p>
          </div>
          <form
            className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              if (isValidReportRange(dateRange)) setAppliedDateRange(dateRange);
            }}
          >
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">From</span>
              <input
                type="date"
                required
                value={dateRange.from}
                onChange={(event) => setDateRange((current) => ({ ...current, from: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-xs font-semibold text-slate-600">To</span>
              <input
                type="date"
                required
                value={dateRange.to}
                onChange={(event) => setDateRange((current) => ({ ...current, to: event.target.value }))}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-green focus:ring-2 focus:ring-emerald-100"
              />
            </label>
            <button
              type="submit"
              disabled={!isValidReportRange(dateRange) || reportLoading}
              className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Apply dates
            </button>
          </form>
        </div>

        {!isValidReportRange(dateRange) && (
          <p role="alert" className="text-sm text-red-600">
            Choose a valid date range of up to 365 days.
          </p>
        )}
        {reportError && (
          <div role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            {reportError}
          </div>
        )}

        {reportLoading ? (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5" aria-label="Loading ad report" aria-busy="true">
            {[0, 1, 2, 3, 4].map((item) => (
              <div key={item} className="h-28 animate-pulse rounded-2xl bg-white" />
            ))}
          </div>
        ) : report ? (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
              {[
                { label: 'Impressions', value: report.summary.impressions },
                { label: 'Clicks', value: report.summary.clicks },
                { label: 'Unique view sessions', value: report.summary.uniqueViews },
                { label: 'Unique click sessions', value: report.summary.uniqueClicks },
                { label: 'CTR', value: `${report.summary.clickThroughRate.toFixed(2)}%` },
              ].map((metric) => (
                <article key={metric.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm">
                  <p className="text-sm font-medium text-slate-500">{metric.label}</p>
                  <p className="mt-3 text-2xl font-bold tabular-nums text-slate-900">
                    {typeof metric.value === 'number' ? metric.value.toLocaleString() : metric.value}
                  </p>
                </article>
              ))}
            </div>

            <article className="rounded-2xl border border-slate-100 bg-white p-5 shadow-sm sm:p-6">
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">Daily activity</h3>
                  <p className="mt-1 text-xs text-slate-500">Impressions and clicks per day</p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-brand-green" />Impressions</span>
                  <span className="inline-flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-brand-orange" />Clicks</span>
                </div>
              </div>
              <div className="overflow-x-auto pb-2">
                <div className="flex min-w-max items-end gap-3">
                  {report.daily.map((day) => {
                    const impressionHeight = day.impressions
                      ? Math.max(4, (day.impressions / reportMaxActivity) * 100)
                      : 0;
                    const clickHeight = day.clicks
                      ? Math.max(4, (day.clicks / reportMaxActivity) * 100)
                      : 0;
                    return (
                      <div
                        key={day.date}
                        role="img"
                        aria-label={`${day.date}: ${day.impressions} impressions, ${day.clicks} clicks`}
                        className="flex w-12 shrink-0 flex-col items-center gap-2"
                      >
                        <div className="flex h-36 items-end gap-1">
                          <span
                            className="w-4 rounded-t bg-brand-green"
                            style={{ height: `${impressionHeight}%` }}
                          />
                          <span
                            className="w-4 rounded-t bg-brand-orange"
                            style={{ height: `${clickHeight}%` }}
                          />
                        </div>
                        <span className="text-[10px] text-slate-500">
                          {new Date(`${day.date}T00:00:00.000Z`).toLocaleDateString(undefined, {
                            month: 'short',
                            day: 'numeric',
                            timeZone: 'UTC',
                          })}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </article>

            <article className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
              <div className="border-b border-slate-100 p-5 sm:p-6">
                <h3 className="font-bold text-slate-900">Campaign breakdown</h3>
                <p className="mt-1 text-xs text-slate-500">
                  Unique sessions are counted once per campaign over the selected dates.
                </p>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Campaign</th>
                      <th className="px-5 py-3 text-right font-semibold">Impressions</th>
                      <th className="px-5 py-3 text-right font-semibold">Unique views</th>
                      <th className="px-5 py-3 text-right font-semibold">Clicks</th>
                      <th className="px-5 py-3 text-right font-semibold">Unique clicks</th>
                      <th className="px-5 py-3 text-right font-semibold">CTR</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.campaigns.map((campaign) => (
                      <tr key={campaign.campaignId}>
                        <td className="px-5 py-3 font-semibold text-slate-800">{campaign.campaignName}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{campaign.impressions.toLocaleString()}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{campaign.uniqueViews.toLocaleString()}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{campaign.clicks.toLocaleString()}</td>
                        <td className="px-5 py-3 text-right tabular-nums">{campaign.uniqueClicks.toLocaleString()}</td>
                        <td className="px-5 py-3 text-right tabular-nums">
                          {campaign.impressions
                            ? ((campaign.clicks / campaign.impressions) * 100).toFixed(2)
                            : '0.00'}%
                        </td>
                      </tr>
                    ))}
                    {!report.campaigns.length && (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-slate-500">
                          No ad activity in this date range.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>
            <p className="text-xs text-slate-500">
              Unique sessions use an anonymous browser-tab identifier. Report dates and daily groupings are in UTC.
            </p>
          </>
        ) : null}
      </section>

      <section>
        <div className="mb-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Campaign performance</h2>
            <p className="mt-1 text-sm text-slate-500">CTR is calculated as clicks divided by impressions.</p>
          </div>
          <button
            type="button"
            onClick={() => void fetchCampaigns()}
            disabled={loading}
            className="rounded-lg bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            Refresh
          </button>
        </div>

        {loading ? (
          <div className="grid gap-5 md:grid-cols-2">
            {[0, 1].map((item) => <div key={item} className="h-80 animate-pulse rounded-2xl bg-white" />)}
          </div>
        ) : campaigns.length ? (
          <div className="grid gap-5 md:grid-cols-2">
            {campaigns.map((campaign) => (
              <article key={campaign._id} className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-sm">
                <div className="relative aspect-[16/8] bg-slate-100">
                  <Image src={campaign.imageUrl} alt={campaign.altText} fill unoptimized className="object-cover" />
                  <span className={`absolute left-3 top-3 rounded-full px-3 py-1 text-xs font-bold capitalize ${statusClass(campaign.status)}`}>
                    {campaign.status}
                  </span>
                </div>
                <div className="space-y-4 p-5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{campaign.campaignName}</p>
                    <h3 className="mt-1 text-lg font-bold text-slate-900">{campaign.title}</h3>
                    {campaign.description && <p className="mt-1 text-sm text-slate-600">{campaign.description}</p>}
                  </div>

                  <div className="grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                    <div>
                      <p className="text-xs text-slate-500">Impressions</p>
                      <p className="mt-1 font-bold tabular-nums text-slate-900">{campaign.impressions.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">Clicks</p>
                      <p className="mt-1 font-bold tabular-nums text-slate-900">{campaign.clicks.toLocaleString()}</p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-500">CTR</p>
                      <p className="mt-1 font-bold tabular-nums text-brand-green">{campaign.clickThroughRate.toFixed(2)}%</p>
                    </div>
                  </div>

                  <div className="text-xs text-slate-500">
                    <p>Runs: {formatDate(campaign.startsAt)} – {formatDate(campaign.endsAt)}</p>
                    <p className="mt-1 truncate">Destination: {campaign.destinationUrl}</p>
                  </div>

                  <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
                    <button
                      type="button"
                      onClick={() => editCampaign(campaign)}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void setCampaignStatus(campaign, campaign.status === 'active' ? 'paused' : 'active')}
                      className="rounded-lg bg-emerald-50 px-3 py-2 text-sm font-semibold text-brand-green hover:bg-emerald-100"
                    >
                      {campaign.status === 'active' ? 'Pause' : 'Activate'}
                    </button>
                    {campaign.status !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (window.confirm(`Archive "${campaign.campaignName}"? It will no longer appear on the homepage.`)) {
                            void setCampaignStatus(campaign, 'archived');
                          }
                        }}
                        className="rounded-lg bg-slate-100 px-3 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-200"
                      >
                        Archive
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <p className="font-semibold text-slate-700">No ad campaigns yet</p>
            <p className="mt-1 text-sm text-slate-500">Create a campaign above to start featuring an image on the homepage.</p>
          </div>
        )}
      </section>
    </div>
  );
}
