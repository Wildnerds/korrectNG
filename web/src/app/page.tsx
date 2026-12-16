import Link from 'next/link';
import HomeSearchExperience from '@/components/HomeSearchExperience';
import ArtisanCard from '@/components/ArtisanCard';
import { serverFetch } from '@/lib/api';
import type { ArtisanProfile } from '@korrectng/shared';

export default async function HomePage() {
  let featuredArtisans: ArtisanProfile[] = [];
  try {
    const res = await serverFetch<ArtisanProfile[]>('/artisans/featured');
    featuredArtisans = res.data || [];
  } catch {
    // Will show empty state
  }

  return (
    <>
      {/* Hero */}
      <section className="relative overflow-x-clip overflow-y-visible bg-gradient-to-br from-[#003c23] via-[#007747] to-[#00a560] py-3 text-white sm:py-4 lg:py-5">
        <div className="pointer-events-none absolute -right-36 -top-40 h-[34rem] w-[34rem] rounded-full bg-emerald-300/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-52 -left-36 h-[34rem] w-[34rem] rounded-full bg-lime-300/10 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="grid items-center gap-2 lg:grid-cols-[1.08fr_.92fr] lg:gap-4">
            <div className="relative z-10">
              <div className="mb-2 inline-flex items-center gap-2 rounded-full border border-lime-300/60 bg-emerald-950/25 px-3 py-1 text-xs font-semibold text-emerald-50 sm:mb-3 sm:text-sm">
                <span className="text-lg text-yellow-300" aria-hidden="true">✦</span>
                Powered by Fisse AI
              </div>
              <h1 className="font-extrabold leading-[1.02] tracking-tight">
                <span className="block text-4xl sm:text-5xl xl:text-6xl">Ask Fisse.</span>
                <span className="block text-2xl text-lime-300 sm:text-3xl xl:text-4xl">Find the Right Professional.</span>
              </h1>
              <p className="mt-2 max-w-xl text-sm leading-5 text-emerald-50 sm:mt-3 sm:text-base sm:leading-6">
                Get smart recommendations, compare quotes, and book trusted professionals — all in one place.
              </p>
              <div className="mt-3 hidden flex-wrap gap-x-5 gap-y-2 text-xs font-semibold text-white/95 sm:flex sm:text-sm">
                <span className="inline-flex items-center gap-2"><span className="text-xl text-lime-300" aria-hidden="true">✓</span> Verified professionals</span>
                <span className="inline-flex items-center gap-2"><span className="text-xl text-yellow-300" aria-hidden="true">⚡</span> Instant recommendations</span>
                <span className="inline-flex items-center gap-2"><span className="text-xl text-lime-300" aria-hidden="true">▣</span> Secure payments</span>
              </div>
            </div>
            <div className="relative hidden h-[230px] items-center justify-center lg:flex" aria-hidden="true">
              <div className="absolute right-8 top-2 h-52 w-52 rounded-full bg-emerald-300/30 blur-3xl" />
              <div className="absolute left-2 top-5 z-10 max-w-[205px] rounded-2xl rounded-br-sm bg-white px-4 py-3 text-sm text-brand-black shadow-xl">
                <p className="font-bold">Hi! I’m <span className="text-brand-green">Fisse</span> 👋</p>
                <p className="mt-1 leading-5">What do you need help with today?</p>
              </div>
              <svg className="absolute bottom-0 right-2 h-[230px] w-[270px] drop-shadow-2xl" viewBox="0 0 280 240" fill="none">
                <defs>
                  <linearGradient id="fisse-shell" x1="88" y1="30" x2="221" y2="230" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#fff" />
                    <stop offset="1" stopColor="#bde9dc" />
                  </linearGradient>
                  <linearGradient id="fisse-trim" x1="45" y1="80" x2="242" y2="180" gradientUnits="userSpaceOnUse">
                    <stop stopColor="#a5ffce" />
                    <stop offset="1" stopColor="#00a55f" />
                  </linearGradient>
                </defs>
                <ellipse cx="166" cy="228" rx="82" ry="10" fill="#003d28" fillOpacity=".35" />
                <path d="M95 171c-19-9-33-19-48-33-8-7-17 4-10 12 16 19 29 32 52 43" fill="url(#fisse-shell)" stroke="#d8fff0" strokeWidth="5" strokeLinecap="round" />
                <path d="M124 165c-7 12-10 25-10 42v19h112v-29c0-24-15-43-37-49" fill="url(#fisse-shell)" stroke="#d8fff0" strokeWidth="4" />
                <path d="M146 173h49" stroke="#00a55f" strokeWidth="7" strokeLinecap="round" />
                <path d="M155 190l14-13 12 13" stroke="#f59e0b" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
                <rect x="69" y="27" width="174" height="135" rx="52" fill="url(#fisse-shell)" stroke="#d8fff0" strokeWidth="4" />
                <rect x="52" y="65" width="25" height="56" rx="12" fill="url(#fisse-trim)" />
                <rect x="235" y="65" width="25" height="56" rx="12" fill="url(#fisse-trim)" />
                <rect x="87" y="49" width="138" height="93" rx="42" fill="#061a1f" />
                <path d="M113 91c0-9 7-16 16-16s16 7 16 16m24 0c0-9 7-16 16-16s16 7 16 16m-67 13c6 9 14 13 23 13s17-4 23-13" stroke="#12e6a3" strokeWidth="8" strokeLinecap="round" />
                <circle cx="64" cy="151" r="13" fill="url(#fisse-shell)" />
              </svg>
            </div>
          </div>
          <div className="mt-3 sm:mt-4">
            <HomeSearchExperience />
          </div>
        </div>
      </section>

      {/* Trust Badges */}
      <section className="bg-white pb-12 pt-10 sm:pb-16 sm:pt-14">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 px-4 sm:px-6 min-[380px]:grid-cols-2 md:grid-cols-4 lg:px-8">
          {[
            { icon: '✓', title: 'Verified profiles', text: 'Know who you are hiring' },
            { icon: '★', title: 'Real customer reviews', text: 'Compare past experiences' },
            { icon: '◇', title: 'Secure transactions', text: 'Escrow protection on-platform' },
            { icon: '⌂', title: 'Local professionals', text: 'Find help in your area' },
          ].map((item) => (
            <div key={item.title} className="flex min-w-0 items-center gap-3 border-gray-200 px-2 sm:border-r last:border-r-0 sm:px-5">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-emerald-50 text-2xl font-bold text-brand-green" aria-hidden="true">{item.icon}</span>
              <div className="min-w-0">
                <h2 className="text-sm font-bold text-brand-black sm:text-base">{item.title}</h2>
                <p className="mt-1 text-xs text-brand-gray sm:text-sm">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section id="how-it-works" className="py-20">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="text-3xl md:text-4xl font-bold text-center mb-4">How KorrectNG Works</h2>
          <p className="text-brand-gray text-center mb-14 max-w-2xl mx-auto">
            From search to completion, every step is protected with escrow payments
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
            {[
              { num: 1, title: 'Search & Book', desc: 'Find verified skilled professionals near you, compare ratings and reviews, then request a booking' },
              { num: 2, title: 'Get a Quote', desc: 'Skilled professional sends you a detailed quote with labor costs and material requirements' },
              { num: 3, title: 'Order Materials', desc: 'Buy materials from verified merchants on the platform with escrow protection, or source your own' },
              { num: 4, title: 'Job Complete', desc: 'Skilled professional completes the work, you confirm satisfaction, and escrow releases payment' },
            ].map((step) => (
              <div key={step.num} className="text-center px-4">
                <div className="w-16 h-16 bg-brand-green text-white rounded-full flex items-center justify-center text-2xl font-bold mx-auto mb-5">
                  {step.num}
                </div>
                <h3 className="font-bold text-lg mb-2">{step.title}</h3>
                <p className="text-brand-gray text-sm">{step.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Artisans */}
      <section className="py-12 sm:py-20 bg-brand-light-gray">
        <div className="max-w-7xl mx-auto px-4">
          <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold text-center mb-8 sm:mb-14">
            Featured Verified Professionals
          </h2>
          {featuredArtisans.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 sm:gap-6 md:gap-8">
              {featuredArtisans.map((artisan) => (
                <ArtisanCard key={artisan._id} artisan={artisan} />
              ))}
            </div>
          ) : (
            <p className="text-center text-brand-gray">
              Featured professionals will appear here once the backend is connected.
            </p>
          )}
          <div className="text-center mt-10">
            <Link
              href="/search"
              className="inline-block px-8 py-3 bg-brand-green text-white rounded-md hover:bg-brand-green-dark transition-colors font-semibold"
            >
              View All Professionals
            </Link>
          </div>
        </div>
      </section>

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
