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
      <section className="relative isolate overflow-hidden bg-gradient-to-br from-[#effff7] via-white to-[#dff8e9] text-brand-black">
        <div className="pointer-events-none absolute -right-28 -top-40 h-[30rem] w-[30rem] rounded-full bg-emerald-100/80 blur-3xl" />
        <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full" viewBox="0 0 1440 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M0 30C170 86 340 102 520 80c160-20 240-28 390-5 210 32 360 12 530-52v77H0V30Z" fill="#16a34a" />
        </svg>
        <div className="relative mx-auto max-w-[1440px] px-4 pb-3 pt-3 sm:px-6 sm:pb-4 lg:px-8">
          <div className="grid items-center gap-2 lg:min-h-[300px] lg:grid-cols-[270px_minmax(0,1fr)_230px] lg:gap-4 xl:grid-cols-[300px_minmax(0,1fr)_260px] xl:gap-5">
            <div className="relative hidden h-[280px] items-end justify-center overflow-visible lg:flex">
              <div className="absolute bottom-5 h-60 w-60 rounded-full bg-emerald-200/70 blur-2xl" aria-hidden="true" />
              <div className="absolute bottom-1 left-1/2 h-[250px] w-[250px] -translate-x-1/2 rounded-full border-[22px] border-emerald-200/70 bg-emerald-100/30" aria-hidden="true" />
              <div className="absolute bottom-1 left-1/2 z-10 h-[270px] w-[270px] -translate-x-1/2 overflow-hidden rounded-full">
                <Image
                  src="/images/fisse-mascot.png"
                  alt="Fisse, KorrectNG's friendly AI assistant"
                  width={1312}
                  height={1199}
                  priority
                  className="h-full w-full scale-[1.14] object-cover object-[50%_18%] drop-shadow-xl"
                />
              </div>
              <div className="absolute bottom-3 left-0 z-20 rounded-2xl border border-white/90 bg-white px-3 py-2.5 text-xs shadow-xl sm:text-sm">
                <span className="block font-bold text-brand-green">Hi, I&apos;m Fisse! 👋</span>
                <span className="mt-0.5 block">What can I help fix?</span>
              </div>
            </div>

            <div className="relative z-10 text-center">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-emerald-100 bg-white px-4 py-2 text-xs font-semibold text-brand-green shadow-sm sm:text-sm">
                <span className="text-brand-orange" aria-hidden="true">✦</span>
                Meet Fisse, your AI home-services guide
              </div>
              <h1 className="mx-auto max-w-4xl text-4xl font-extrabold leading-[1.02] tracking-tight text-brand-black sm:text-5xl lg:text-[42px] xl:text-[46px] 2xl:text-[52px]">
                Ask Fisse.
                <span className="block text-brand-green xl:whitespace-nowrap">Find the right professional.</span>
              </h1>
              <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-700 sm:text-base sm:leading-7">
                Describe what you need. Get practical guidance, compare trusted professionals, and book with confidence.
              </p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs font-semibold text-slate-800 sm:gap-2.5 sm:text-sm">
                {[
                  { icon: '✓', label: 'Verified professionals' },
                  { icon: '✦', label: 'Helpful AI recommendations' },
                  { icon: '✓', label: 'Secure payments' },
                ].map((benefit) => (
                  <span key={benefit.label} className="inline-flex min-h-8 items-center gap-1.5 rounded-full border border-emerald-100 bg-white/90 px-2.5 py-1.5 shadow-sm sm:min-h-9 sm:gap-2 sm:px-3">
                    <span className="text-brand-green" aria-hidden="true">{benefit.icon}</span>
                    {benefit.label}
                  </span>
                ))}
              </div>
            </div>

            <div className="relative hidden h-[280px] lg:block" aria-label="KorrectNG home services">
              <svg className="absolute left-0 top-5 h-56 w-56 text-emerald-400/35" viewBox="0 0 220 220" fill="none" aria-hidden="true">
                <path d="M190 34c34 20 28 76-6 101-26 19-69 7-86 46-9 20 2 34 19 39" stroke="currentColor" strokeWidth="7" strokeLinecap="round" />
              </svg>
              <div className="absolute right-4 top-5 flex h-20 w-20 rotate-[7deg] items-center justify-center rounded-[25px] border border-emerald-100 bg-white shadow-xl shadow-emerald-950/10">
                <svg className="h-12 w-12 text-brand-green" viewBox="0 0 48 48" fill="currentColor" aria-hidden="true">
                  <path d="m5 23 19-16 19 16v3H39v17H29V30h-10v13H9V26H5v-3Z" />
                </svg>
              </div>
              <div className="absolute left-3 top-[105px] flex h-20 w-20 -rotate-[8deg] items-center justify-center rounded-[25px] border border-emerald-100 bg-white shadow-xl shadow-emerald-950/10">
                <svg className="h-12 w-12 text-brand-green" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M17 31 31 17" />
                  <path d="M13 35c-5-5-5-12 0-17l5-5 7 7-5 5c-2 2-2 5 0 7l-7 3Z" />
                  <path d="M31 17l4-4 5 5-4 4" />
                </svg>
              </div>
              <div className="absolute right-1 top-[132px] flex h-20 w-20 rotate-[8deg] items-center justify-center rounded-[25px] border border-emerald-100 bg-white shadow-xl shadow-emerald-950/10">
                <svg className="h-12 w-12 text-brand-green" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M24 5 40 12v10c0 10-6 17-16 21C14 39 8 32 8 22V12l16-7Z" fill="#e8faf0" />
                  <path d="m16 24 5 5 12-13" />
                </svg>
              </div>
              <div className="absolute bottom-0 left-[74px] flex h-20 w-20 -rotate-[6deg] items-center justify-center rounded-[25px] border border-emerald-100 bg-white shadow-xl shadow-emerald-950/10">
                <svg className="h-12 w-12 text-brand-green" viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M5 9h6l5 23h19l5-16H13" fill="#eefaf3" />
                  <circle cx="20" cy="38" r="3" fill="currentColor" stroke="none" />
                  <circle cx="36" cy="38" r="3" fill="currentColor" stroke="none" />
                </svg>
              </div>
            </div>
          </div>

          <div className="relative z-10 mx-auto mt-1 max-w-[1200px]">
            <HomeSearchExperience />
          </div>

          <div className="relative z-10 mx-auto mt-5 grid max-w-[1200px] grid-cols-2 gap-2 rounded-full border border-white/90 bg-white/90 px-4 py-3 shadow-lg shadow-emerald-950/5 sm:gap-3 sm:px-6 md:grid-cols-4 md:gap-0 md:px-7">
            {[
              { icon: '✓', title: 'Verified profiles', text: 'Know who you are hiring' },
              { icon: '★', title: 'Real customer reviews', text: 'Compare past experiences' },
              { icon: '◆', title: 'Secure transactions', text: 'Shop with confidence on-platform' },
              { icon: '⌖', title: 'Local professionals', text: 'Find help in your area' },
            ].map((item) => (
              <div key={item.title} className="flex min-w-0 items-center gap-2 px-1 sm:gap-3 md:border-r md:border-slate-200 md:px-4 last:border-r-0">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-lg font-bold text-brand-green sm:h-11 sm:w-11 sm:text-xl" aria-hidden="true">{item.icon}</span>
                <div className="min-w-0">
                  <h2 className="text-[11px] font-bold text-brand-black sm:text-sm">{item.title}</h2>
                  <p className="mt-0.5 text-[10px] leading-4 text-brand-gray sm:text-xs">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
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
