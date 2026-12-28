'use client';

import Link from 'next/link';
import Image from 'next/image';
import { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { apiFetch } from '@/lib/api';

export default function Navbar() {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);

  // Fetch unread notification count
  useEffect(() => {
    if (user) {
      const fetchUnreadCount = async () => {
        try {
          const res = await apiFetch<{ count: number }>('/notifications/unread-count');
          setUnreadCount(res.data?.count || 0);
        } catch {
          // Ignore errors
        }
      };
      fetchUnreadCount();
      // Refresh every 30 seconds
      const interval = setInterval(fetchUnreadCount, 30000);
      return () => clearInterval(interval);
    }
  }, [user]);

  const dashboardLink =
    user?.role === 'admin'
      ? '/admin'
      : user?.role === 'artisan'
        ? '/dashboard/artisan'
        : user?.role === 'merchant'
          ? '/dashboard/merchant'
          : '/dashboard/customer';
  const isHomePage = pathname === '/';

  return (
    <nav className={`${isHomePage ? 'bg-[#effff7]/90' : 'bg-white shadow-sm'} sticky top-0 z-50`}>
      <div className={`${isHomePage ? 'mx-auto max-w-[1360px] px-4 pt-1.5 sm:px-6 lg:px-0' : 'mx-auto max-w-7xl px-4 sm:px-6 lg:px-8'}`}>
        <div className={`flex items-center justify-between ${isHomePage ? 'h-[58px] rounded-full border border-white/90 bg-white/95 px-5 shadow-sm sm:px-8' : 'h-16'}`}>
          <Link
            href="/"
            onClick={(event) => {
              if (
                event.button !== 0 ||
                event.metaKey ||
                event.ctrlKey ||
                event.shiftKey ||
                event.altKey
              ) return;
              event.preventDefault();
              window.location.assign('/');
            }}
            aria-label="KorrectNG home"
            className="flex items-center gap-2 text-xl font-bold text-brand-green"
          >
            <Image
              src="/images/korrectng-logo.png"
              alt=""
              width={54}
              height={36}
              className="h-10 w-[60px] rounded-md object-cover"
              priority
            />
            <span>
              Korrect<span className="text-brand-orange">NG</span>
            </span>
          </Link>

          <div className="hidden lg:flex items-center gap-4 xl:gap-6">
            <Link href="/" className="rounded-full bg-brand-green px-4 py-2 text-sm text-white font-semibold">
              Home
            </Link>
            <Link href="/#how-it-works" className="text-sm text-brand-black hover:text-brand-green font-medium">
              How It Works
            </Link>
            <Link href="/search" className="text-sm text-brand-black hover:text-brand-green font-medium">
              Find Professionals
            </Link>
            <Link href="/shop" className="text-sm text-brand-black hover:text-brand-green font-medium">
              Shop Materials
            </Link>
            <Link href="/#fisse" className="inline-flex items-center gap-2 text-sm text-brand-black hover:text-brand-green font-medium">
              Ask Fisse
              <span className="rounded-full bg-brand-green px-2 py-0.5 text-xs font-bold text-white">AI</span>
            </Link>
          </div>

          <div className="hidden lg:flex items-center gap-4">
            {user ? (
              <>
                <span className="text-brand-gray">
                  Hi, <span className="font-medium text-brand-black">{user.firstName || 'there'}</span>
                </span>
                <Link
                  href="/dashboard/notifications"
                  className="relative p-2 text-brand-black hover:text-brand-green"
                  title="Notifications"
                >
                  <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1 -right-1 bg-red-500 text-white text-xs font-bold rounded-full w-5 h-5 flex items-center justify-center">
                      {unreadCount > 99 ? '99+' : unreadCount}
                    </span>
                  )}
                </Link>
                <Link
                  href={dashboardLink}
                  className="text-brand-black hover:text-brand-green font-medium"
                >
                  Dashboard
                </Link>
                <button
                  onClick={logout}
                  className="rounded-full border-2 border-brand-green px-5 py-2 text-brand-green hover:bg-brand-green hover:text-white transition-colors font-semibold"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="px-4 py-2 border-2 border-brand-green text-brand-green rounded-md hover:bg-brand-green hover:text-white transition-colors font-semibold"
                >
                  Sign In
                </Link>
                <Link
                  href="/signup?role=artisan"
                  className="px-6 py-2 bg-brand-green text-white rounded-md hover:bg-brand-green-dark transition-colors font-semibold"
                >
                  Get Verified
                </Link>
              </>
            )}
          </div>

          {/* Mobile menu button */}
          <button
            className="lg:hidden p-3 -mr-2 min-h-[44px] min-w-[44px] flex items-center justify-center"
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label="Toggle menu"
          >
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
        </div>

        {/* Mobile menu */}
        {menuOpen && (
          <div className="lg:hidden pb-4 border-t">
            <div className="flex flex-col gap-2 pt-4">
              <Link href="/" className="px-4 py-3 text-brand-green hover:bg-gray-50 font-semibold min-h-[44px] flex items-center">
                Home
              </Link>
              <Link href="/#how-it-works" className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center">
                How It Works
              </Link>
              <Link href="/search" className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center">
                Find Professionals
              </Link>
              <Link href="/shop" className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center">
                Shop Materials
              </Link>
              <Link href="/#fisse" className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center gap-2">
                Ask Fisse
                <span className="rounded-full bg-brand-green px-2 py-0.5 text-xs font-bold text-white">AI</span>
              </Link>
              {user ? (
                <>
                  <span className="px-4 py-3 text-brand-gray min-h-[44px] flex items-center">
                    Hi, <span className="font-medium text-brand-black ml-1">{user.firstName || 'there'}</span>
                  </span>
                  <Link
                    href="/dashboard/notifications"
                    className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center justify-between"
                  >
                    <span className="flex items-center gap-2">
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
                      </svg>
                      Notifications
                    </span>
                    {unreadCount > 0 && (
                      <span className="bg-red-500 text-white text-xs font-bold rounded-full px-2 py-0.5">
                        {unreadCount > 99 ? '99+' : unreadCount}
                      </span>
                    )}
                  </Link>
                  <Link href={dashboardLink} className="px-4 py-3 text-brand-black hover:text-brand-green hover:bg-gray-50 font-medium min-h-[44px] flex items-center">
                    Dashboard
                  </Link>
                  <button
                    onClick={logout}
                    className="mx-4 mt-2 px-4 py-3 border-2 border-brand-green text-brand-green rounded-md font-semibold min-h-[44px]"
                  >
                    Sign Out
                  </button>
                </>
              ) : (
                <>
                  <Link href="/login" className="mx-4 mt-2 px-4 py-3 border-2 border-brand-green text-brand-green rounded-md text-center font-semibold min-h-[44px] flex items-center justify-center">
                    Sign In
                  </Link>
                  <Link href="/signup?role=artisan" className="mx-4 px-4 py-3 bg-brand-green text-white rounded-md text-center font-semibold min-h-[44px] flex items-center justify-center">
                    Get Verified
                  </Link>
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </nav>
  );
}
