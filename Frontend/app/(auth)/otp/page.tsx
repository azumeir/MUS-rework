'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import AuthLayout from '@/components/AuthLayout';
import { FormField, Notice, primaryButton, secondaryButton, textButton } from '@/components/ui';

export default function OtpPage() {
  const router = useRouter();
  const { login, isAuthenticated, role: currentRole, loading: authLoading } = useAuth();

  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [isCodeSent, setIsCodeSent] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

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

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const pendingEmail = sessionStorage.getItem('pendingOtpEmail');
      if (pendingEmail) {
        setEmail(pendingEmail);
        setIsCodeSent(true);
        setSuccessMessage(`Enter the code we emailed to ${pendingEmail}.`);
      }
    }
  }, []);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!email.trim()) {
      setErrorMessage('Please enter your email address first.');
      return;
    }

    setLoading(true);
    try {
      const response = await authApi.requestOtp(email.trim());
      setIsCodeSent(true);
      setCooldown(response.retryAfterSeconds);
      setSuccessMessage(response.message || `A verification code has been dispatched to ${email}.`);
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pendingOtpEmail', email.trim());
      }
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to send OTP. Please verify your email.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!email.trim()) {
      setErrorMessage('Please enter your email.');
      return;
    }
    if (!code.trim() || code.trim().length !== 6) {
      setErrorMessage('Please enter a valid 6-digit numeric verification code.');
      return;
    }

    setLoading(true);
    try {
      const result = await authApi.verifyOtp(email.trim(), code.trim());
      
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('pendingOtpEmail');
      }

      login(result.token, result.user);
    } catch (err: any) {
      setErrorMessage(err.message || 'Verification failed. The code may have expired or is invalid.');
    } finally {
      setLoading(false);
    }
  };

  if (!authLoading && isAuthenticated) {
    return null;
  }

  return (
    <AuthLayout title="Sign in with a code" intro="We email you a 6-digit code to sign in or confirm your account.">
      <div className="mb-5 space-y-3 empty:hidden">
        <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />
        <Notice notice={successMessage ? { type: 'success', text: successMessage } : null} />
      </div>

      <div className="space-y-5">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleRequestOtp();
          }}
          className="flex items-end gap-2"
        >
          <FormField
            id="otp-email"
            label="Email address"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="flex-1 min-w-0"
          />
          <button type="submit" disabled={loading || cooldown > 0} className={`shrink-0 py-2.5 ${secondaryButton}`}>
            {cooldown > 0 ? `Resend in ${cooldown}s` : isCodeSent ? 'Resend' : 'Send code'}
          </button>
        </form>

        {isCodeSent && (
          <form onSubmit={handleVerifyOtp} className="space-y-5">
            <FormField
              id="otp-code"
              label="6-digit code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              autoFocus
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            />
            <button type="submit" disabled={loading || code.length !== 6} className={`w-full py-2.5 ${primaryButton}`}>
              {loading ? 'Checking...' : 'Sign in'}
            </button>
          </form>
        )}
      </div>

      <Link href="/" className={`mt-6 inline-block ${textButton}`}>
        Use my password instead
      </Link>
    </AuthLayout>
  );
}
