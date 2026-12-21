'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiFetch } from '@/lib/api';

interface LearningInsight {
  _id: string;
  category: string;
  intent: string;
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
  createdAt: string;
}

export default function FisseLearningPage() {
  const [insights, setInsights] = useState<LearningInsight[]>([]);
  const [guidance, setGuidance] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [error, setError] = useState('');

  const loadInsights = useCallback(async () => {
    try {
      const response = await apiFetch<LearningInsight[]>('/admin/fisse-learning');
      setInsights(response.data || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load Fisse learning insights.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  const reviewInsight = async (insight: LearningInsight, decision: 'approve' | 'reject') => {
    setSavingId(insight._id);
    setError('');
    try {
      await apiFetch(`/admin/fisse-learning/${insight._id}/review`, {
        method: 'POST',
        body: JSON.stringify({ decision, guidance: guidance[insight._id] || '' }),
      });
      setInsights((items) => items.filter((item) => item._id !== insight._id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not review this insight.');
    } finally {
      setSavingId(null);
    }
  };

  if (loading) return <div className="py-10 text-center">Loading Fisse learning insights...</div>;

  return (
    <div>
      <h1 className="mb-2 text-3xl font-bold">Fisse learning review</h1>
      <p className="mb-8 max-w-3xl text-sm text-brand-gray">
        Review excerpts from conversations whose owners opted in. Approved guidance is detached from the excerpt and may be used in future Fisse responses. Rejecting an item removes it.
      </p>

      {error && <p role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      {insights.length === 0 ? (
        <div className="rounded-xl bg-white p-6 text-brand-gray">No opted-in insights are waiting for review.</div>
      ) : (
        <div className="space-y-5">
          {insights.map((insight) => (
            <section key={insight._id} className="rounded-xl bg-white p-6 shadow-sm">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-bold">{insight.category}</h2>
                  <p className="text-xs text-brand-gray">Intent: {insight.intent}</p>
                </div>
                <time className="text-xs text-brand-gray" dateTime={insight.createdAt}>
                  {new Date(insight.createdAt).toLocaleDateString()}
                </time>
              </div>

              <div className="mb-4 space-y-2 rounded-lg bg-gray-50 p-4">
                {insight.messages.map((message, index) => (
                  <p key={`${message.role}-${index}`} className="whitespace-pre-wrap text-sm">
                    <span className="font-semibold">{message.role === 'user' ? 'Visitor' : 'Fisse'}:</span> {message.content}
                  </p>
                ))}
              </div>

              <label className="mb-2 block text-sm font-semibold" htmlFor={`guidance-${insight._id}`}>
                Reviewed guidance to add (minimum 20 characters)
              </label>
              <textarea
                id={`guidance-${insight._id}`}
                value={guidance[insight._id] || ''}
                onChange={(event) => setGuidance((current) => ({ ...current, [insight._id]: event.target.value }))}
                maxLength={1000}
                rows={3}
                className="mb-4 w-full rounded-lg border border-gray-200 p-3 text-sm outline-none focus:border-brand-green"
                placeholder="Write concise, safe guidance that applies beyond this one conversation."
              />

              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void reviewInsight(insight, 'approve')}
                  disabled={savingId === insight._id || (guidance[insight._id] || '').trim().length < 20}
                  className="rounded-lg bg-brand-green px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                >
                  Approve guidance
                </button>
                <button
                  type="button"
                  onClick={() => void reviewInsight(insight, 'reject')}
                  disabled={savingId === insight._id}
                  className="rounded-lg border border-red-200 px-4 py-2 text-sm font-semibold text-red-700 disabled:opacity-50"
                >
                  Reject and delete
                </button>
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
