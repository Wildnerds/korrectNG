'use client';

import { FormEvent, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiFetch } from '@/lib/api';
import { LOCATIONS } from '@korrectng/shared';

interface Recommendation {
  _id: string;
  businessName: string;
  slug: string;
  location: string;
  averageRating: number;
  totalReviews: number;
  trade?: string;
  category?: string;
}

interface FisseResult {
  category: string;
  trade?: string;
  merchantCategory?: string;
  emergency: boolean;
  diyPossible: boolean;
  message: string;
  solutions: string[];
  artisans: Recommendation[];
  merchants: Recommendation[];
}

interface Props {
  compact?: boolean;
  autoOpen?: boolean;
  dense?: boolean;
}

const QUICK_PROBLEMS = [
  'No electricity',
  'Water is leaking',
  'My AC is not cooling',
  'My car broke down',
  'I need building materials',
];

export default function FisseExperience({ compact = false, autoOpen = false, dense = false }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(!compact || autoOpen);
  const [step, setStep] = useState<'problem' | 'symptoms' | 'location' | 'result' | 'resolved'>('problem');
  const [problem, setProblem] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [location, setLocation] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<FisseResult | null>(null);
  const [professionalsRequested, setProfessionalsRequested] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus({ preventScroll: true });
  }, [open, step]);

  useEffect(() => {
    if (compact && autoOpen) setOpen(true);
  }, [compact, autoOpen]);

  const submitProblem = (value: string) => {
    const cleaned = value.trim();
    if (!cleaned) return;
    setProblem(cleaned);
    setStep('symptoms');
  };

  const submitProblemForm = (event: FormEvent) => {
    event.preventDefault();
    submitProblem(problem);
  };

  const submitSymptoms = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({ problem, symptoms }),
      });
      if (!response.data) throw new Error('Fisse could not prepare safe next steps.');
      setResult(response.data);
      setProfessionalsRequested(false);
      setStep('result');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fisse could not prepare safe next steps.');
    } finally {
      setLoading(false);
    }
  };

  const getRecommendations = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError('');
    try {
      const response = await apiFetch<FisseResult>('/fisse/assist', {
        method: 'POST',
        body: JSON.stringify({ problem, symptoms, location, findProfessionals: true }),
      });
      if (!response.data) throw new Error('Fisse could not prepare a recommendation.');
      setResult(response.data);
      setProfessionalsRequested(true);
      setStep('result');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Fisse could not prepare a recommendation.');
    } finally {
      setLoading(false);
    }
  };

  const reset = () => {
    setStep('problem');
    setProblem('');
    setSymptoms('');
    setLocation('');
    setResult(null);
    setProfessionalsRequested(false);
    setError('');
  };

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed bottom-5 right-5 z-40 flex h-14 items-center gap-3 rounded-full bg-brand-green px-5 text-white shadow-2xl ring-4 ring-white/80 transition-transform hover:-translate-y-1"
        aria-label="Open Fisse AI assistant"
      >
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 text-lg">✦</span>
        <span className="font-bold">Ask Fisse</span>
      </button>
    );
  }

  return (
    <div className={`${compact ? 'fixed bottom-5 right-5 z-40 w-[calc(100%-2rem)] max-w-[390px] rounded-3xl shadow-2xl' : 'mx-auto w-full max-w-none'} overflow-hidden bg-white text-brand-black`}>
      {!dense && (
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="relative flex h-11 w-11 items-center justify-center rounded-full bg-brand-green text-xl text-white">
              ✦
              <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-400" />
            </div>
            <div>
              <div className="font-bold">Fisse</div>
              <div className="text-xs text-brand-gray">AI problem assistant</div>
            </div>
          </div>
          {compact && (
            <button type="button" onClick={() => setOpen(false)} className="rounded-full p-2 text-brand-gray hover:bg-gray-100" aria-label="Close Fisse">
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>
      )}

      <div className={`${dense ? 'max-h-[360px] px-0 py-2' : compact ? 'max-h-[520px] px-5 py-5' : 'max-h-[560px] px-5 py-5'} overflow-y-auto`}>
        {step !== 'result' && !dense && (
          <div className={`rounded-2xl rounded-tl-md bg-brand-light-gray ${dense ? 'mb-3 px-3 py-2 text-xs leading-5' : 'mb-5 px-4 py-3 text-sm leading-6'}`}>
            {step === 'problem' && 'Hi, I’m Fisse. What problem would you like help solving?'}
            {step === 'symptoms' && 'Thanks. What symptoms are you noticing, or what happens when you use it? I’ll suggest safe checks first.'}
            {step === 'location' && 'If the checks did not fix it, where are you? I’ll look for nearby verified professionals.'}
          </div>
        )}

        {step === 'problem' && dense && (
          <>
            <form onSubmit={submitProblemForm} className="flex items-center gap-2 rounded-full border border-gray-200 bg-white p-1.5 focus-within:border-brand-green">
              <span className="pl-2 text-xl text-brand-green" aria-hidden="true">✦</span>
              <input ref={inputRef} value={problem} onChange={(event) => setProblem(event.target.value)} placeholder="Describe a repair or project..." className="min-w-0 flex-1 bg-transparent px-1 text-sm text-brand-black outline-none placeholder:text-gray-500" maxLength={500} />
              <button type="submit" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-green text-white disabled:opacity-50" aria-label="Ask Fisse" disabled={!problem.trim()}>
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 12h14m-7-7 7 7-7 7" /></svg>
              </button>
            </form>
            <div className="mt-2 flex min-w-0 items-center gap-2">
              <span className="shrink-0 text-[11px] font-semibold text-brand-green">Popular:</span>
              <div className="no-scrollbar flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-1">
                {QUICK_PROBLEMS.map((item) => (
                  <button key={item} type="button" onClick={() => submitProblem(item)} className="shrink-0 whitespace-nowrap rounded-full border border-brand-green/20 bg-white px-3 py-1.5 text-[11px] font-semibold text-brand-green hover:bg-brand-green/5">
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {step === 'problem' && !dense && (
          <form onSubmit={submitProblemForm}>
            <div className={`flex flex-wrap ${dense ? 'mb-2 gap-1.5' : 'mb-3 gap-2'}`}>
              {QUICK_PROBLEMS.map((item) => (
                <button key={item} type="button" onClick={() => submitProblem(item)} className={`rounded-full border border-brand-green/20 bg-white font-semibold text-brand-green hover:bg-brand-green/5 ${dense ? 'px-2.5 py-1.5 text-[11px]' : 'px-3 py-2 text-xs'}`}>
                  {item}
                </button>
              ))}
            </div>
            <div className={`flex gap-2 rounded-xl border border-gray-200 focus-within:border-brand-green ${dense ? 'p-1.5' : 'rounded-2xl p-2'}`}>
              <input ref={inputRef} value={problem} onChange={(event) => setProblem(event.target.value)} placeholder="Describe the problem..." className={`min-w-0 flex-1 outline-none ${dense ? 'px-2 text-xs' : 'px-3 text-sm'}`} maxLength={500} />
              <button type="submit" className={`rounded-lg bg-brand-green font-bold text-white disabled:opacity-50 ${dense ? 'px-3 py-2 text-xs' : 'rounded-xl px-4 py-2 text-sm'}`} disabled={!problem.trim()}>Send</button>
            </div>
          </form>
        )}

        {step === 'symptoms' && (
          <form onSubmit={submitSymptoms}>
            {problem && <div className="mb-3 ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-brand-green px-4 py-3 text-sm text-white">{problem}</div>}
            <div className="flex gap-2 rounded-2xl border border-gray-200 p-2 focus-within:border-brand-green">
              <input ref={inputRef} value={symptoms} onChange={(event) => setSymptoms(event.target.value)} placeholder="Examples: started yesterday, noisy, not turning on..." className="min-w-0 flex-1 px-3 text-sm outline-none" maxLength={500} />
              <button type="submit" disabled={loading} className="rounded-xl bg-brand-green px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{loading ? 'Checking...' : 'Get safe steps'}</button>
            </div>
            <button type="button" onClick={() => setStep('problem')} className="mt-3 text-xs font-semibold text-brand-gray hover:text-brand-green">Change problem</button>
            {error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          </form>
        )}

        {step === 'location' && (
          <form onSubmit={getRecommendations}>
            {problem && <div className="mb-2 ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-brand-green px-4 py-3 text-sm text-white">{problem}</div>}
            {symptoms && <div className="mb-3 ml-auto max-w-[85%] rounded-2xl rounded-tr-md bg-brand-green/90 px-4 py-3 text-sm text-white">{symptoms}</div>}
            <label htmlFor="fisse-location" className="sr-only">Your location</label>
            <input ref={inputRef} id="fisse-location" list="fisse-locations" value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Type your city or area" className="mb-3 w-full rounded-xl border border-gray-200 px-4 py-3 text-sm outline-none focus:border-brand-green" maxLength={100} required />
            <datalist id="fisse-locations">
              {LOCATIONS.map((item) => <option key={item} value={item} />)}
            </datalist>
            {error && <p className="mb-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
            <button type="submit" disabled={loading} className="w-full rounded-xl bg-brand-green px-4 py-3 text-sm font-bold text-white disabled:opacity-50">
              {loading ? 'Finding professionals...' : 'Find a professional'}
            </button>
          </form>
        )}

        {step === 'result' && result && (
          <div>
            <div className={`mb-4 rounded-2xl px-4 py-3 text-sm leading-6 ${result.emergency ? 'bg-red-50 text-red-800' : 'bg-brand-light-gray'}`}>
              {result.message}
            </div>
            <h3 className="mb-2 text-sm font-bold">{result.diyPossible ? 'Safe DIY checks to try' : 'Safety steps'}</h3>
            <ul className="mb-5 space-y-2">
              {result.solutions.map((solution) => (
                <li key={solution} className="flex gap-2 text-sm leading-5">
                  <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-orange" />
                  <span>{solution}</span>
                </li>
              ))}
            </ul>

            {!professionalsRequested && (
              <div className="mb-5 rounded-2xl border border-brand-green/15 bg-emerald-50 p-4">
                {result.diyPossible ? (
                  <>
                    <p className="mb-3 text-sm font-bold">Did that fix the problem?</p>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <button type="button" onClick={() => setStep('resolved')} className="flex-1 rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                        Yes, it’s fixed
                      </button>
                      <button type="button" onClick={() => setStep('location')} className="flex-1 rounded-xl border border-brand-green px-3 py-2.5 text-sm font-bold text-brand-green">
                        No, find a professional
                      </button>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="mb-3 text-sm font-bold">This may need a skilled professional.</p>
                    <button type="button" onClick={() => setStep('location')} className="w-full rounded-xl bg-brand-green px-3 py-2.5 text-sm font-bold text-white">
                      Find a professional
                    </button>
                  </>
                )}
              </div>
            )}

            {result.artisans.length > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-sm font-bold">Recommended professionals</h3>
                <div className="space-y-2">
                  {result.artisans.map((artisan) => (
                    <button key={artisan._id} type="button" onClick={() => router.push(`/artisan/${artisan.slug}`)} className="flex w-full items-center justify-between rounded-xl border border-gray-200 px-3 py-3 text-left hover:border-brand-green">
                      <div>
                        <div className="text-sm font-bold">{artisan.businessName}</div>
                        <div className="text-xs text-brand-gray">{artisan.location}</div>
                      </div>
                      <div className="text-xs font-bold text-brand-orange">★ {artisan.averageRating?.toFixed(1) || 'New'}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {result.merchants.length > 0 && (
              <div className="mb-4">
                <h3 className="mb-2 text-sm font-bold">Trusted merchants for materials</h3>
                <div className="space-y-2">
                  {result.merchants.map((merchant) => (
                    <button key={merchant._id} type="button" onClick={() => router.push(`/merchant/${merchant.slug}`)} className="flex w-full items-center justify-between rounded-xl border border-gray-200 px-3 py-3 text-left hover:border-brand-orange">
                      <div>
                        <div className="text-sm font-bold">{merchant.businessName}</div>
                        <div className="text-xs text-brand-gray">{merchant.location}</div>
                      </div>
                      <div className="text-xs font-bold text-brand-orange">★ {merchant.averageRating?.toFixed(1) || 'New'}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {professionalsRequested && result.artisans.length === 0 && result.merchants.length === 0 && (
              <button type="button" onClick={() => router.push(result.trade ? `/search?trade=${encodeURIComponent(result.trade)}${location ? `&location=${encodeURIComponent(location)}` : ''}` : '/search')} className="mb-4 w-full rounded-xl border border-brand-green px-4 py-3 text-sm font-bold text-brand-green">
                Search all matching options
              </button>
            )}

            <button type="button" onClick={reset} className="w-full text-center text-xs font-bold text-brand-gray hover:text-brand-green">Start a new problem</button>
          </div>
        )}

        {step === 'resolved' && (
          <div className="rounded-2xl bg-emerald-50 px-4 py-5 text-center">
            <div className="mb-2 text-2xl text-brand-green" aria-hidden="true">✓</div>
            <h3 className="mb-2 font-bold">Glad you got it sorted!</h3>
            <p className="mb-4 text-sm text-brand-gray">If the problem returns or you want a professional, Fisse can help you find one.</p>
            <button type="button" onClick={reset} className="rounded-xl bg-brand-green px-4 py-2.5 text-sm font-bold text-white">Start a new problem</button>
          </div>
        )}
      </div>
    </div>
  );
}
