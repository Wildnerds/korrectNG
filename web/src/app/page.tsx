import Link from 'next/link';
import Image from 'next/image';
import HomeSearchExperience from '@/components/HomeSearchExperience';
import FeaturedProfessionalsSection from '@/components/FeaturedProfessionalsSection';
import HomepageAdsSection from '@/components/HomepageAdsSection';
import type { HomepageAd } from '@/components/HomepageAdsSection';
import { serverFetch } from '@/lib/api';
import type { ArtisanProfile } from '@korrectng/shared';

export default async function HomePage() {
  let featuredArtisans: ArtisanProfile[] = [];
  let homepageAds: HomepageAd[] = [];
  try {
    const res = await serverFetch<ArtisanProfile[]>('/artisans/featured');
    featuredArtisans = res.data || [];
  } catch {
    // Will show empty state
  }
  try {
    const res = await serverFetch<HomepageAd[]>('/ads/homepage');
    homepageAds = res.data || [];
  } catch {
    // Ads are optional on the homepage.
  }

  const processSteps = [
    { num: 1, title: 'Search & Book', icon: 'search', desc: 'Find verified skilled professionals near you, compare ratings and reviews, then request a booking.' },
    { num: 2, title: 'Get a Quote', icon: 'quote', desc: 'A skilled professional sends a detailed quote with labor costs and material requirements.' },
    { num: 3, title: 'Order Materials', icon: 'materials', desc: 'Buy from verified merchants, or let the professional source materials for the job.' },
    { num: 4, title: 'Job Complete', icon: 'complete', desc: 'The professional completes the work. Confirm you are satisfied, then escrow releases payment.' },
  ];

  return (
    <>
      {/* Hero */}
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#f7fff9] via-white to-[#e4f8ec] text-brand-black">
        <div className="pointer-events-none absolute -left-36 top-24 h-72 w-72 rounded-full bg-emerald-200/50 blur-3xl" />
        <div className="pointer-events-none absolute -right-24 -top-28 h-[34rem] w-[34rem] rounded-full bg-green-200/50 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-14 lg:px-8 lg:pb-0 lg:pt-12">
          <div className="grid items-center gap-8 lg:grid-cols-[1.1fr_.9fr] lg:gap-10">
            <div className="relative z-10">
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white/90 px-3 py-1.5 text-xs font-bold uppercase tracking-[0.12em] text-brand-green shadow-sm sm:text-sm">
                <span className="text-base text-brand-orange" aria-hidden="true">✦</span>
                Your trusted home services marketplace
              </div>
              <h1 className="max-w-3xl text-4xl font-extrabold leading-[1.02] tracking-tight text-brand-black sm:text-5xl lg:text-6xl xl:text-7xl">
                Ask Fisse.
                <span className="mt-1 block text-brand-green">Find the Right Professional.</span>
              </h1>
              <p className="mt-5 max-w-2xl text-base leading-7 text-slate-700 sm:text-lg sm:leading-8">
                Get smart recommendations, compare quotes, and book trusted professionals — all in one place.
              </p>
              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-3 text-sm font-semibold text-slate-800">
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-brand-green" aria-hidden="true">✓</span>
                  Verified professionals
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-amber-100 text-lg text-brand-orange" aria-hidden="true">⚡</span>
                  Smart recommendations
                </span>
                <span className="inline-flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-lg text-brand-green" aria-hidden="true">◆</span>
                  Secure payments
                </span>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-[430px] lg:max-w-[500px]">
              <div className="absolute inset-4 rounded-full bg-emerald-300/50 blur-3xl" aria-hidden="true" />
              <div className="relative overflow-hidden rounded-[2rem] border border-white/80 bg-brand-green shadow-2xl shadow-emerald-900/20 sm:rounded-[2.5rem]">
                <Image
                  src="/images/fisse-mascot.png"
                  alt="Fisse, KorrectNG's AI assistant, ready to help you find a professional"
                  width={1312}
                  height={1199}
                  priority
                  className="h-auto w-full object-cover"
                />
              </div>
              <div className="absolute left-2 top-5 max-w-[190px] rounded-2xl border border-emerald-50 bg-white/95 px-4 py-3 text-sm font-medium leading-5 text-slate-800 shadow-xl sm:-left-5 sm:top-10 sm:max-w-[225px] sm:px-5 sm:py-4 sm:text-base">
                Hi, I&apos;m <span className="font-bold text-brand-green">Fisse!</span> 👋
                <span className="mt-1 block">How can I help you today?</span>
              </div>
            </div>
          </div>

          <div className="relative z-10 mx-auto mt-8 max-w-6xl lg:-mt-14 lg:translate-y-8">
            <HomeSearchExperience />
          </div>
        </div>
      </section>

      {/* Trust Badges */}
      <section className="bg-gradient-to-b from-emerald-50 to-white px-4 pb-8 pt-10 sm:px-6 sm:pb-10 sm:pt-14 lg:px-8">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-3 rounded-[2rem] border border-emerald-50 bg-white/95 p-4 shadow-xl shadow-emerald-950/5 sm:gap-4 sm:p-5 md:grid-cols-4 md:rounded-full md:px-7">
          {[
            { icon: '✓', title: 'Verified profiles', text: 'Know who you are hiring' },
            { icon: '★', title: 'Real customer reviews', text: 'Compare past experiences' },
            { icon: '◆', title: 'Secure transactions', text: 'Escrow protection on-platform' },
            { icon: '⌖', title: 'Local professionals', text: 'Find help in your area' },
          ].map((item) => (
            <div key={item.title} className="flex min-w-0 items-center gap-3 px-1 sm:px-3 md:border-r md:border-slate-200 md:px-4 last:border-r-0">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-xl font-bold text-brand-green sm:h-12 sm:w-12 sm:text-2xl" aria-hidden="true">
                {item.icon}
              </span>
              <div className="min-w-0">
                <h2 className="text-xs font-bold text-brand-black sm:text-sm">{item.title}</h2>
                <p className="mt-1 text-[11px] leading-4 text-brand-gray sm:text-xs">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" aria-labelledby="how-it-works-title" className="relative isolate overflow-hidden bg-gradient-to-br from-[#effff5] via-[#ddf8e9] to-[#c7f4dc]">
        <div className="pointer-events-none absolute -left-32 top-20 h-80 w-80 rounded-full bg-emerald-300/30 blur-3xl" />
        <div className="pointer-events-none absolute -right-40 top-0 h-[34rem] w-[34rem] rounded-full bg-white/60 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(230px,0.8fr)_minmax(0,2.2fr)] lg:gap-8">
            <div className="relative mx-auto flex h-[250px] w-full max-w-[250px] items-end justify-center sm:h-[330px] sm:max-w-[330px] lg:h-[460px] lg:max-w-none">
              <div className="absolute bottom-8 h-48 w-48 rounded-full bg-emerald-300/50 blur-3xl sm:h-64 sm:w-64" />
              <Image
                src="/images/fisse-mascot.png"
                alt="Fisse, KorrectNG's AI assistant"
                width={460}
                height={520}
                className="relative z-10 h-full w-full rounded-[45%_45%_0_0] object-cover object-[50%_18%] drop-shadow-xl"
              />
            </div>

            <div>
              <header className="mx-auto max-w-3xl text-center">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-300/70 px-4 py-2 text-sm font-bold text-emerald-950 shadow-sm">
                  <span className="text-lg text-white" aria-hidden="true">✦</span>
                  Simple. Fast. Reliable.
                </span>
                <h2 id="how-it-works-title" className="mt-4 text-4xl font-extrabold tracking-tight text-brand-black sm:text-5xl xl:text-6xl">
                  How KorrectNG <span className="relative inline-block text-brand-green">Works<span className="absolute -bottom-1 left-0 h-1 w-full rounded-full bg-emerald-300" /></span>
                </h2>
                <p className="mx-auto mt-3 max-w-2xl text-base text-emerald-950/75 sm:text-lg">
                  From search to completion, every step is protected with escrow payments.
                </p>
              </header>

              <ol className="mt-9 grid gap-x-5 gap-y-7 sm:grid-cols-2 xl:grid-cols-4">
                {processSteps.map((step, index) => (
                  <li key={step.num} className="relative pt-4">
                    <span className="absolute left-1/2 top-0 z-20 flex h-11 w-11 -translate-x-1/2 items-center justify-center rounded-full bg-emerald-500 text-xl font-extrabold text-white shadow-md shadow-emerald-900/20">
                      {step.num}
                    </span>
                    <article className="flex h-full min-h-[285px] flex-col items-center rounded-[1.75rem] border border-white bg-white/85 px-4 pb-6 pt-10 text-center shadow-lg shadow-emerald-950/10 backdrop-blur-sm transition-transform hover:-translate-y-1">
                      <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                        <svg className="h-10 w-10" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                          {step.icon === 'search' ? (
                            <>
                              <circle cx="20" cy="20" r="12" />
                              <path d="m29 29 11 11" />
                              <path d="M14 20h12M20 14v12" />
                            </>
                          ) : step.icon === 'quote' ? (
                            <>
                              <path d="M7 8h34v25H22l-10 8v-8H7z" />
                              <path d="m24 13 2.5 5.2 5.7.8-4.1 4 .9 5.7-5-2.7-5 2.7.9-5.7-4.1-4 5.7-.8z" />
                            </>
                          ) : step.icon === 'materials' ? (
                            <>
                              <rect x="5" y="9" width="38" height="27" rx="4" />
                              <path d="M5 17h38M12 27h10" />
                              <path d="m33 25 4 2v5c0 3-2 5-4 6-2-1-4-3-4-6v-5z" />
                            </>
                          ) : (
                            <>
                              <circle cx="24" cy="24" r="18" />
                              <path d="m15 24 6 6 13-14" />
                            </>
                          )}
                        </svg>
                      </div>
                      <h3 className="text-lg font-extrabold text-brand-black">{step.title}</h3>
                      <p className="mt-3 text-sm leading-6 text-brand-gray">{step.desc}</p>
                    </article>
                    {index < processSteps.length - 1 && (
                      <span className="absolute -right-[1.15rem] top-1/2 z-30 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-emerald-500 text-2xl font-bold leading-none text-white shadow-md xl:flex" aria-hidden="true">
                        ›
                      </span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </section>

      <FeaturedProfessionalsSection artisans={featuredArtisans} />
      <HomepageAdsSection ads={homepageAds} />

      {/* Shop Materials & Equipment */}
      <section className="py-12 sm:py-20">
        <div className="max-w-7xl mx-auto px-4">
          <div className="bg-gradient-to-r from-brand-orange to-orange-500 rounded-2xl p-8 md:p-12 text-white">
            <div className="max-w-3xl">
              <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold mb-4">
                Need Materials & Equipment?
              </h2>
              <p className="text-lg opacity-90 mb-6">
                Browse verified merchants for quality supplies, tools, and equipment at competitive prices.
                Compare prices, read reviews, and order with escrow protection.
              </p>
              <div className="flex flex-col sm:flex-row gap-4">
                <Link
                  href="/shop"
                  className="px-8 py-3 bg-white text-brand-orange rounded-md hover:bg-gray-100 transition-colors font-semibold text-center"
                >
                  Shop Now
                </Link>
                <Link
                  href="/signup?role=merchant"
                  className="px-8 py-3 border-2 border-white text-white rounded-md hover:bg-white hover:text-brand-orange transition-colors font-semibold text-center"
                >
                  Sell on KorrectNG
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CTA - Artisans */}
      <section className="py-20 bg-brand-green text-white text-center">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-bold mb-5">Are You A Skilled Professional?</h2>
          <p className="text-lg mb-8 opacity-90">
            Get verified on KorrectNG and get more customers who trust quality work
          </p>
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link
              href="/signup?role=artisan"
              className="px-8 py-3 bg-white text-brand-green rounded-md hover:bg-gray-100 transition-colors font-semibold"
            >
              Get Verified Today
            </Link>
            <Link
              href="/#how-it-works"
              className="px-8 py-3 border-2 border-white text-white rounded-md hover:bg-white hover:text-brand-green transition-colors font-semibold"
            >
              Learn More
            </Link>
          </div>
        </div>
      </section>

      {/* CTA - Merchants */}
      <section className="py-16 bg-brand-light-gray text-center">
        <div className="max-w-3xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-bold mb-5 text-brand-black">Sell on KorrectNG</h2>
          <p className="text-lg mb-8 text-brand-gray">
            Join our marketplace and reach customers who need quality supplies, tools, and equipment.
            Low 5% commission, escrow protection, and trusted platform.
          </p>
          <Link
            href="/signup?role=merchant"
            className="inline-block px-8 py-3 bg-brand-orange text-white rounded-md hover:bg-orange-600 transition-colors font-semibold"
          >
            Become a Merchant
          </Link>
        </div>
      </section>
    </>
  );
}
