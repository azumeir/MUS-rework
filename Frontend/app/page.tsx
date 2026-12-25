'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import Dialog from '@/components/Dialog';
import AuthLayout from '@/components/AuthLayout';
import { Eye, EyeOff } from '@/components/icons';
import { field, FormField, Notice, primaryButton, secondaryButton, textButton } from '@/components/ui';

const DEMO_PASSWORD = 'Murdoch2025!';
const DEMO_ACCOUNTS = [
  { role: 'Admin', email: 'admin@murdoch.edu.au' },
  { role: 'Staff', email: 'staff@murdoch.edu.au' },
  { role: 'Student', email: 'student@murdoch.edu.au' },
  { role: 'Guest', email: 'guest@murdoch.edu.au' },
];

export default function LoginPage() {
  const router = useRouter();
  const { login, isAuthenticated, role: currentRole, loading: authLoading, sessionExpired } = useAuth();

  const [role, setRole] = useState('Student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [showDisclaimerModal, setShowDisclaimerModal] = useState(true);

  useEffect(() => {
    if (!authLoading && isAuthenticated) {
      const normalizedRole = (currentRole || '').toLowerCase();
      if (normalizedRole.includes('admin')) {
        router.replace('/admin/dashboard');
      } else if (normalizedRole.includes('staff')) {
        router.replace('/staff/dashboard');
      } else if (normalizedRole.includes('guest') || normalizedRole.includes('visitor')) {
        router.replace('/guest');
      } else {
        router.replace('/dashboard');
      }
    }
  }, [authLoading, isAuthenticated, currentRole, router]);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!email.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setLoading(true);
    try {
      const result = await authApi.login(email.trim(), password, role);
      
      const normalizedRole = (result.user?.role || role).toLowerCase();
      let redirectTarget = '/dashboard';

      if (normalizedRole.includes('admin')) {
        redirectTarget = '/admin/dashboard';
      } else if (normalizedRole.includes('staff')) {
        redirectTarget = '/staff/dashboard';
      } else if (normalizedRole.includes('guest') || normalizedRole.includes('visitor')) {
        redirectTarget = '/guest';
      }

      login(result.token, result.user, redirectTarget);
    } catch (err: any) {
      setErrorMessage(err.message || 'Authentication failed. Please verify your credentials.');
    } finally {
      setLoading(false);
    }
  };

  if (!authLoading && isAuthenticated) {
    return null;
  }

  return (
    <>
      <AuthLayout title="Sign in" intro="Use your university email and password.">
        {!errorMessage && sessionExpired && (
          <p role="status" className="mb-5 p-4 rounded-md border border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200 text-base">
            Your session has ended. Please sign in again.
          </p>
        )}
        {errorMessage && (
          <div className="mb-5">
            <Notice notice={{ type: 'error', text: errorMessage }} />
          </div>
        )}

        <form onSubmit={handleSignIn} className="space-y-5">
          <div>
            <label htmlFor="sign-in-role" className="block mb-1.5 text-base font-semibold">
              I am a
            </label>
            <select id="sign-in-role" value={role} onChange={(e) => setRole(e.target.value)} className={`w-full ${field}`}>
              <option value="Student">Student</option>
              <option value="Staff">Staff member</option>
              <option value="Admin">Administrator</option>
              <option value="Guest">Visitor</option>
            </select>
          </div>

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
              <Link href="/forgot-password" className={textButton}>
                Forgot password
              </Link>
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

          <button type="submit" disabled={loading} className={`w-full py-2.5 ${primaryButton}`}>
            {loading ? 'Signing in...' : 'Sign in'}
          </button>
        </form>

        <div className="mt-5 flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/register" className={textButton}>
            Create an account
          </Link>
          <Link href="/otp" className={textButton}>
            Email me a code instead
          </Link>
        </div>

        <div className="mt-8 pt-6 border-t border-neutral-300 dark:border-neutral-700">
          <p className="mb-3 text-base font-semibold">Try a demo account</p>
          <div className="flex flex-wrap gap-2">
            {DEMO_ACCOUNTS.map((account) => (
              <button
                key={account.role}
                type="button"
                title={`Fill ${account.role} demo credentials`}
                onClick={() => {
                  setRole(account.role);
                  setEmail(account.email);
                  setPassword(DEMO_PASSWORD);
                }}
                className={secondaryButton}
              >
                {account.role}
              </button>
            ))}
          </div>
        </div>
      </AuthLayout>

      {showDisclaimerModal && !sessionExpired && (
        <Dialog title="This is a student project" onClose={() => setShowDisclaimerModal(false)} size="max-w-md">
          <p className="text-base">
            It was made for coursework at Murdoch University and is not an official university service. It is still being
            worked on.
          </p>
          <button type="button" autoFocus onClick={() => setShowDisclaimerModal(false)} className={`mt-5 ${primaryButton}`}>
            Continue
          </button>
        </Dialog>
      )}
    </>
  );
}
