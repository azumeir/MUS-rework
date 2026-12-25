'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { PASSWORD_RULE, isStrongPassword } from '@/lib/password';
import { useAuth } from '@/context/AuthContext';
import AuthLayout from '@/components/AuthLayout';
import { FormField, Notice, primaryButton, textButton } from '@/components/ui';

const INTRO = {
  request: 'We will email you a 6-digit code.',
  reset: 'Enter the code from the email, then choose a new password.',
  done: 'You can sign in with your new password.',
};

export default function ForgotPasswordPage() {
  const router = useRouter();
  const { isAuthenticated, role: currentRole, loading: authLoading } = useAuth();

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

  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!email.trim()) {
      setErrorMessage('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSuccessMessage('A reset verification code has been dispatched to your email.');
      setStep('reset');
    } catch (err: any) {
      setErrorMessage(err.message || 'Unable to process reset request. Please check your email.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!code.trim()) {
      setErrorMessage('Please enter the reset code from your email.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    if (!isStrongPassword(newPassword)) {
      setErrorMessage(PASSWORD_RULE);
      return;
    }

    setLoading(true);
    try {
      await authApi.resetPassword({
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });

      setSuccessMessage('Your password has been changed.');
      setStep('done');
    } catch (err: any) {
      setErrorMessage(err.message || 'Password reset failed. Code may have expired.');
    } finally {
      setLoading(false);
    }
  };

  if (!authLoading && isAuthenticated) {
    return null;
  }

  return (
    <AuthLayout title="Reset your password" intro={INTRO[step]}>
      <div className="mb-5 space-y-3 empty:hidden">
        <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />
        <Notice notice={successMessage ? { type: 'success', text: successMessage } : null} />
      </div>

      {step === 'request' && (
        <form onSubmit={handleRequestReset} className="space-y-5">
          <FormField id="reset-email" label="Email address" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button type="submit" disabled={loading} className={`w-full py-2.5 ${primaryButton}`}>
            {loading ? 'Sending...' : 'Send code'}
          </button>
        </form>
      )}

      {step === 'reset' && (
        <form onSubmit={handleResetPassword} className="space-y-5">
          <FormField id="reset-code" label="6-digit code" type="text" inputMode="numeric" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} />
          <FormField
            id="reset-password"
            label="New password"
            type="password"
            required
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            hint="At least 8 characters, with upper and lower case letters, a number and a symbol"
          />
          <FormField id="reset-confirm" label="New password again" type="password" required autoComplete="new-password" value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} />
          <button type="submit" disabled={loading} className={`w-full py-2.5 ${primaryButton}`}>
            {loading ? 'Changing password...' : 'Change password'}
          </button>
        </form>
      )}

      {step === 'done' ? (
        <Link href="/" className={`inline-block ${primaryButton}`}>
          Sign in
        </Link>
      ) : (
        <Link href="/" className={`mt-6 inline-block ${textButton}`}>
          Back to sign in
        </Link>
      )}
    </AuthLayout>
  );
}
