'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { emailEnabled } from '@/lib/features';
import { homePathFor } from '@/lib/roles';
import { useAuth } from '@/context/AuthContext';
import AuthLayout from '@/components/AuthLayout';
import { Eye, EyeOff } from '@/components/icons';
import { divided, field, FormField, muted, Notice, primaryButton, textButton } from '@/components/ui';

const DEMO_PASSWORD = 'Murdoch2025!';
const DEMO_ACCOUNTS = [
  { role: 'Student', email: 'student@murdoch.edu.au', detail: 'Timetable, campus pass, events and the shop' },
  { role: 'Staff', email: 'staff@murdoch.edu.au', detail: 'Publish events, hand over orders, answer feedback' },
  { role: 'Admin', email: 'admin@murdoch.edu.au', detail: 'Accounts, moderation and logs' },
  { role: 'Guest', email: 'guest@murdoch.edu.au', detail: 'What a visitor to the campus sees' },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, role: currentRole, loading: authLoading, sessionExpired } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signingInAs, setSigningInAs] = useState('');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    if (!authLoading && isAuthenticated) router.replace(homePathFor(currentRole));
  }, [authLoading, isAuthenticated, currentRole, router]);

  const signIn = async (address: string, secret: string) => {
    setErrorMessage('');
    setSigningInAs(address);
    try {
      const result = await authApi.login(address, secret);
      login(result.token, result.user, homePathFor(result.user.role));
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'You could not be signed in. Please try again.');
    } finally {
      setSigningInAs('');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    signIn(email.trim(), password);
  };

  if (!authLoading && isAuthenticated) {
    return null;
  }

  const busy = signingInAs !== '';

  return (
    <AuthLayout
      title="Sign in"
      intro="This is a student project, not an official Murdoch University service. Pick a demo account to look around."
    >
      {!errorMessage && sessionExpired && (
        <p role="status" className="mb-5 p-4 rounded-md border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 text-base">
          Your session has ended. Please sign in again.
        </p>
      )}
      <div className="mb-5 empty:hidden">
        <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />
      </div>

      <ul aria-label="Demo accounts" className={`border-y border-neutral-300 dark:border-neutral-700 ${divided}`}>
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.role}>
            <button
              type="button"
              disabled={busy}
              onClick={() => signIn(account.email, DEMO_PASSWORD)}
              className="group w-full py-3 flex items-center justify-between gap-6 text-left disabled:opacity-60 disabled:cursor-default cursor-pointer"
            >
              <span>
                <span className="block text-base font-semibold underline-offset-4 group-hover:underline">{account.role}</span>
                <span className={`block text-sm ${muted}`}>{account.detail}</span>
              </span>
              <span className="shrink-0 text-sm font-semibold underline underline-offset-4 group-hover:text-[#E12744]">
                {signingInAs === account.email ? 'Signing in...' : 'Open'}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p role="status" className={`mt-3 min-h-5 text-sm ${muted}`}>
        {busy && 'The first sign-in after a quiet spell can take up to a minute while the server starts.'}
      </p>

      <h2 className="mt-6 mb-4 text-xl font-bold">Use your own account</h2>
      <form onSubmit={handleSubmit} className="space-y-5">
        <FormField
          id="sign-in-email"
          label="Email address"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />

        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-4">
            <label htmlFor="sign-in-password" className="text-base font-semibold">
              Password
            </label>
            {emailEnabled && (
              <Link href="/forgot-password" className={textButton}>
                Forgot password
              </Link>
            )}
          </div>
          <div className="relative">
            <input
              id="sign-in-password"
              type={showPassword ? 'text' : 'password'}
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`w-full pr-11 ${field}`}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute inset-y-0 right-0 px-3 cursor-pointer"
              aria-label={showPassword ? 'Hide password' : 'Show password'}
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </div>

        <button type="submit" disabled={busy} className={`w-full py-2.5 ${primaryButton}`}>
          {busy && signingInAs === email.trim() ? 'Signing in...' : 'Sign in'}
        </button>
      </form>

      {emailEnabled && (
        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/register" className={textButton}>
            Create an account
          </Link>
          <Link href="/otp" className={textButton}>
            Email me a code instead
          </Link>
        </div>
      )}
    </AuthLayout>
  );
}
