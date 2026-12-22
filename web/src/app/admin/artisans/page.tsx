'use client';

import { useState, useEffect } from 'react';
import { useToast } from '@/components/Toast';
import { apiFetch } from '@/lib/api';
import { getTradeLabel } from '@korrectng/shared';
import Cookies from 'js-cookie';

interface Artisan {
  _id: string;
  businessName: string;
  trade: string;
  location: string;
  phoneNumber: string;
  verificationStatus: 'pending' | 'in-review' | 'approved' | 'rejected';
  isPublished: boolean;
  averageRating: number;
  totalReviews: number;
  user?: {
    _id: string;
    firstName: string;
    lastName: string;
    email: string;
    phone?: string;
    isActive: boolean;
  };
  createdAt: string;
}

interface ArtisanPagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export default function AdminArtisansPage() {
  const { showToast } = useToast();
  const [artisans, setArtisans] = useState<Artisan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');
  const [phoneInput, setPhoneInput] = useState('');
  const [phoneSearch, setPhoneSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pagination, setPagination] = useState<ArtisanPagination>({
    page: 1,
    limit: 20,
    total: 0,
    pages: 1,
  });
  const [verifying, setVerifying] = useState<string | null>(null);
  const [managingArtisan, setManagingArtisan] = useState<string | null>(null);

  useEffect(() => {
    fetchArtisans();
  }, [filter, page, phoneSearch]);

  async function fetchArtisans() {
    const token = Cookies.get('token');
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (filter !== 'all') params.set('status', filter);
      if (phoneSearch) params.set('phone', phoneSearch);
      const res = await apiFetch<{ data: Artisan[]; pagination?: ArtisanPagination }>(
        `/admin/artisans?${params.toString()}`,
        { token }
      );
      setArtisans(res.data?.data || []);
      if (res.data?.pagination) setPagination(res.data.pagination);
    } catch {
      showToast('Failed to load skilled professionals', 'error');
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(id: string) {
    const token = Cookies.get('token');
    setVerifying(id);
    try {
      await apiFetch(`/admin/artisans/${id}/verify`, {
        method: 'POST',
        token,
      });
      showToast('Skilled professional verified successfully', 'success');
      fetchArtisans();
    } catch (err: any) {
      showToast(err.message || 'Failed to verify skilled professional', 'error');
    } finally {
      setVerifying(null);
    }
  }

  async function handleStatusChange(artisan: Artisan) {
    if (!artisan.user) {
      showToast('Could not find the account for this professional', 'error');
      return;
    }

    const isActive = !artisan.user.isActive;
    const action = isActive ? 'reactivate' : 'deactivate';
    if (!confirm(`Are you sure you want to ${action} ${artisan.user.email}?`)) return;

    setManagingArtisan(artisan._id);
    try {
      await apiFetch(`/admin/users/${artisan.user._id}/status`, {
        method: 'PATCH',
        token: Cookies.get('token'),
        body: JSON.stringify({ isActive }),
      });
      setArtisans(current => current.map(item =>
        item._id === artisan._id
          ? {
              ...item,
              isPublished: false,
              user: item.user ? { ...item.user, isActive } : undefined,
            }
          : item
      ));
      showToast(
        isActive
          ? 'Account reactivated; its listing remains unpublished'
          : 'Account deactivated and its listing hidden',
        'success'
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : `Failed to ${action} professional`,
        'error'
      );
    } finally {
      setManagingArtisan(null);
    }
  }

  async function handleDelete(artisan: Artisan) {
    if (!artisan.user) {
      showToast('Could not find the account for this professional', 'error');
      return;
    }
    if (!confirm(`Permanently delete ${artisan.businessName} and its account? This cannot be undone.`)) {
      return;
    }
    const linkedPhone = artisan.user.phone || artisan.phoneNumber;
    const confirmation = prompt(
      linkedPhone
        ? `Type ${linkedPhone} to confirm permanent deletion.`
        : `Type ${artisan.user.email} to confirm permanent deletion.`
    );
    if (confirmation === null) return;
    const matchesConfirmation = linkedPhone
      ? confirmation.replace(/\D/g, '') === linkedPhone.replace(/\D/g, '')
      : confirmation.trim().toLowerCase() === artisan.user.email.toLowerCase();
    if (!matchesConfirmation) {
      showToast('Confirmation did not match; the account was not deleted', 'error');
      return;
    }

    setManagingArtisan(artisan._id);
    try {
      await apiFetch(`/admin/users/${artisan.user._id}`, {
        method: 'DELETE',
        token: Cookies.get('token'),
        body: JSON.stringify(
          linkedPhone
            ? { confirmPhone: confirmation }
            : { confirmEmail: confirmation }
        ),
      });
      setArtisans(current => current.filter(item => item._id !== artisan._id));
      const nextTotal = Math.max(0, pagination.total - 1);
      const nextPages = Math.max(1, Math.ceil(nextTotal / pagination.limit));
      setPagination(current => ({ ...current, total: nextTotal, pages: nextPages }));
      if (artisans.length === 1 && page > nextPages) setPage(nextPages);
      showToast('Professional and account permanently deleted', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to delete professional',
        'error'
      );
    } finally {
      setManagingArtisan(null);
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <span className="px-2 py-1 text-xs rounded-full bg-green-100 text-green-700">Verified</span>;
      case 'in-review':
        return <span className="px-2 py-1 text-xs rounded-full bg-yellow-100 text-yellow-700">In Review</span>;
      case 'rejected':
        return <span className="px-2 py-1 text-xs rounded-full bg-red-100 text-red-700">Rejected</span>;
      default:
        return <span className="px-2 py-1 text-xs rounded-full bg-gray-100 text-gray-700">Pending</span>;
    }
  };

  return (
    <div>
      <h1 className="text-3xl font-bold mb-8">Skilled Professionals</h1>

      <div className="flex gap-2 mb-6">
        {['all', 'pending', 'verified', 'rejected'].map((s) => (
          <button
            key={s}
            onClick={() => {
              setFilter(s);
              setPage(1);
            }}
            className={`px-4 py-2 rounded-md font-medium transition-colors capitalize ${
              filter === s
                ? 'bg-brand-green text-white'
                : 'bg-white text-brand-gray hover:bg-gray-100'
            }`}
          >
            {s}
          </button>
        ))}
      </div>

      <form
        className="flex flex-wrap gap-2 mb-6"
        onSubmit={(event) => {
          event.preventDefault();
          setPhoneSearch(phoneInput.trim());
          setPage(1);
        }}
      >
        <label className="sr-only" htmlFor="artisan-phone-search">Search by mobile number</label>
        <input
          id="artisan-phone-search"
          type="tel"
          value={phoneInput}
          onChange={(event) => setPhoneInput(event.target.value)}
          placeholder="Search by mobile number"
          className="min-w-64 rounded-md border border-gray-200 px-3 py-2 text-sm"
        />
        <button type="submit" className="rounded-md bg-brand-green px-4 py-2 text-sm font-medium text-white">
          Search
        </button>
        {(phoneInput || phoneSearch) && (
          <button
            type="button"
            onClick={() => {
              setPhoneInput('');
              setPhoneSearch('');
              setPage(1);
            }}
            className="rounded-md border border-gray-200 px-4 py-2 text-sm"
          >
            Clear
          </button>
        )}
      </form>

      {loading ? (
        <div className="text-center py-10">Loading...</div>
      ) : artisans.length > 0 ? (
        <div className="bg-white rounded-xl overflow-hidden">
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Business
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Trade
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Mobile
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Location
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Status
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Rating
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {artisans.map((artisan) => (
                <tr key={artisan._id}>
                  <td className="px-6 py-4">
                    <div>
                      <div className="font-medium">{artisan.businessName}</div>
                      {artisan.user && (
                        <div className="text-sm text-gray-500">
                          {artisan.user.firstName} {artisan.user.lastName} - {artisan.user.email}
                        </div>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {getTradeLabel(artisan.trade)}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {artisan.user?.phone || artisan.phoneNumber || '-'}
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {artisan.location}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start gap-1">
                      {getStatusBadge(artisan.verificationStatus)}
                      {artisan.user && (
                        <span className={`px-2 py-1 text-xs rounded-full ${
                          artisan.user.isActive
                            ? 'bg-green-50 text-green-700'
                            : 'bg-gray-100 text-gray-700'
                        }`}>
                          {artisan.user.isActive ? 'Account active' : 'Account deactivated'}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-6 py-4 text-sm">
                    {artisan.averageRating > 0 ? (
                      <span>{artisan.averageRating.toFixed(1)} ({artisan.totalReviews})</span>
                    ) : (
                      <span className="text-gray-400">No reviews</span>
                    )}
                  </td>
                  <td className="px-6 py-4">
                    <div className="flex flex-col items-start gap-2">
                      {artisan.verificationStatus !== 'approved' && (
                        <button
                          onClick={() => handleVerify(artisan._id)}
                          disabled={
                            verifying === artisan._id ||
                            managingArtisan === artisan._id ||
                            artisan.user?.isActive === false
                          }
                          className="px-3 py-1 bg-green-600 text-white text-sm rounded hover:bg-green-700 disabled:opacity-50"
                        >
                          {verifying === artisan._id ? 'Verifying...' : 'Verify'}
                        </button>
                      )}
                      {artisan.user && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStatusChange(artisan)}
                            disabled={managingArtisan === artisan._id || verifying === artisan._id}
                            className="text-sm text-brand-green hover:underline disabled:opacity-50"
                          >
                            {managingArtisan === artisan._id
                              ? 'Working...'
                              : artisan.user.isActive ? 'Deactivate' : 'Reactivate'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(artisan)}
                            disabled={managingArtisan === artisan._id || verifying === artisan._id}
                            className="text-sm text-red-600 hover:underline disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t px-6 py-4 text-sm">
            <span className="text-gray-500">
              {pagination.total} professional{pagination.total === 1 ? '' : 's'}
            </span>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setPage(current => Math.max(1, current - 1))}
                disabled={page <= 1 || loading}
                className="rounded border px-3 py-1.5 disabled:opacity-50"
              >
                Previous
              </button>
              <span>Page {page} of {Math.max(1, pagination.pages)}</span>
              <button
                type="button"
                onClick={() => setPage(current => Math.min(pagination.pages, current + 1))}
                disabled={page >= pagination.pages || loading}
                className="rounded border px-3 py-1.5 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="text-center py-10 text-brand-gray">No skilled professionals found</div>
      )}
    </div>
  );
}
