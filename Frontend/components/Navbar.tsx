'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import { useCart } from '@/context/CartContext';
import { LogOut, Menu, ShoppingBag, X } from '@/components/icons';

import ThemeToggle from './ThemeToggle';
import { primaryButton } from '@/components/ui';
import UserSettingsModal from './UserSettingsModal';

const ACTIVE_LINK = 'text-[#C01F39] dark:text-rose-300 underline decoration-2 underline-offset-8 decoration-[#E12744]';
const INACTIVE_LINK = 'text-neutral-600 dark:text-neutral-300 hover:text-[#E12744]';

export default function Navbar() {
  const { user, isAuthenticated, logout, role } = useAuth();
  const { totalCount, setIsCartOpen } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [showUserSettings, setShowUserSettings] = useState(false);
  const pathname = usePathname();
  const isAuthPage = pathname === '/' || pathname.startsWith('/register') || pathname.startsWith('/otp') || pathname.startsWith('/forgot-password');

  if (isAuthPage) {
    return (
      <div className="fixed top-4 right-4 sm:top-6 sm:right-6 z-40">
        <ThemeToggle />
      </div>
    );
  }

  const normalizedRole = (role || '').toLowerCase();
  const isStaff = isAuthenticated && (normalizedRole.includes('staff') || normalizedRole.includes('admin'));
  const isAdmin = isAuthenticated && normalizedRole.includes('admin');
  const isGuest = isAuthenticated && (normalizedRole.includes('guest') || normalizedRole.includes('visitor'));
  const isStudent = isAuthenticated && !isStaff && !isGuest;

  const homeHref = !isAuthenticated
    ? '/'
    : isStaff
    ? isAdmin
      ? '/admin/dashboard'
      : '/staff/dashboard'
    : isGuest
    ? '/guest'
    : '/dashboard';

  const guestLinks = [
    { href: '/guest', label: 'Visitor home' },
    { href: '/merchandise', label: 'Merchandise' },
    { href: '/faq', label: 'Help' },
  ];
  const studentLinks = [
    { href: '/dashboard', label: 'Dashboard' },
    { href: '/community', label: 'Community' },
    { href: '/timetable', label: 'Timetable' },
    { href: '/merchandise', label: 'Merchandise' },
    { href: '/feedback', label: 'Feedback' },
    { href: '/qr', label: 'Campus pass' },
  ];
  const staffLinks = [
    { href: '/staff/dashboard', label: 'Staff' },
    { href: '/staff/merchandise', label: 'Stock and orders' },
    { href: '/admin/moderation', label: 'Moderation' },
    { href: '/admin/analysis', label: 'Polls' },
    { href: '/timetable', label: 'Timetable' },
    { href: '/qr', label: 'Codes and passes' },
  ];
  const adminLinks = [
    { href: '/admin/dashboard', label: 'Admin' },
    { href: '/admin/roles', label: 'Accounts' },
    { href: '/admin/logs', label: 'Logs' },
  ];
  const links = isStudent ? studentLinks : isStaff ? [...(isAdmin ? adminLinks : []), ...staffLinks] : guestLinks;
  const accountName = user ? user.firstName || user.name || user.email.split('@')[0] : '';

  return (
    <header className="sticky top-0 z-40 w-full bg-white dark:bg-neutral-900 border-b border-neutral-300 dark:border-neutral-700">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href={homeHref} className="shrink-0">
          <img src="/assets/logo.png" alt="Murdoch University" className="h-8 sm:h-10 w-auto dark-invert-white" />
        </Link>

        <nav aria-label="Main" className={`hidden ${isAdmin ? 'xl:flex' : 'lg:flex'} items-center gap-1`}>
          {links.map(({ href, label }) => {
            const isActive = pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                aria-current={isActive ? 'page' : undefined}
                className={`px-2.5 py-2 text-sm font-medium whitespace-nowrap ${isActive ? ACTIVE_LINK : INACTIVE_LINK}`}
              >
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-1 sm:gap-2">
          {!isStaff && (
            <button
              type="button"
              onClick={() => setIsCartOpen(true)}
              className="relative p-2 hover:text-[#E12744] cursor-pointer"
              title="View Shopping Cart"
              aria-label={`Cart, ${totalCount} ${totalCount === 1 ? 'item' : 'items'}`}
            >
              <ShoppingBag size={20} />
              {totalCount > 0 && (
                <span className="absolute -top-1 -right-1 bg-[#E12744] text-white text-xs font-bold w-5 h-5 rounded-full flex items-center justify-center">
                  {totalCount}
                </span>
              )}
            </button>
          )}

          {user && (
            <button
              type="button"
              onClick={() => setShowUserSettings(true)}
              title="Open user information and settings"
              aria-label="Open user information and settings"
              className="px-2 py-2 text-sm font-medium max-w-28 truncate hover:text-[#E12744] cursor-pointer"
            >
              {accountName}
            </button>
          )}

          {isAuthenticated ? (
            <button type="button" onClick={logout} className="p-2 hover:text-[#E12744] cursor-pointer" title="Sign out" aria-label="Sign out">
              <LogOut size={18} />
            </button>
          ) : (
            <Link href="/" className={`whitespace-nowrap ${primaryButton}`}>
              Sign in
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-menu"
            aria-label={mobileMenuOpen ? 'Close menu' : 'Open menu'}
            className={`${isAdmin ? 'xl:hidden' : 'lg:hidden'} p-2 hover:text-[#E12744] cursor-pointer`}
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <nav
          id="mobile-menu"
          aria-label="Menu"
          className={`${isAdmin ? 'xl:hidden' : 'lg:hidden'} px-4 sm:px-6 pb-4 border-t border-neutral-200 dark:border-neutral-800 divide-y divide-neutral-200 dark:divide-neutral-800`}
        >
          {links.map(({ href, label }) => (
            <Link
              key={href}
              href={href}
              onClick={() => setMobileMenuOpen(false)}
              aria-current={pathname.startsWith(href) ? 'page' : undefined}
              className="block py-3 text-base font-medium aria-[current=page]:text-[#C01F39] dark:aria-[current=page]:text-rose-300 hover:text-[#E12744]"
            >
              {label}
            </Link>
          ))}
        </nav>
      )}

      <UserSettingsModal isOpen={showUserSettings} onClose={() => setShowUserSettings(false)} />
    </header>
  );
}
