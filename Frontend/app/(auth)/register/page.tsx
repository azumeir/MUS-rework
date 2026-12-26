'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { authApi } from '@/lib/api';
import { PASSWORD_RULE, isStrongPassword } from '@/lib/password';
import { useAuth } from '@/context/AuthContext';
import AuthLayout from '@/components/AuthLayout';
import { field, FormField, Notice, primaryButton } from '@/components/ui';

function validateAndFormatSingaporePhone(input: string): {
  valid: boolean;
  formatted: string;
  error?: string;
} {
  const trimmed = input.trim();
  if (!trimmed) {
    return { valid: false, formatted: '', error: 'Phone number is required.' };
  }

  if (trimmed.startsWith('+') && !trimmed.startsWith('+65')) {
    return {
      valid: false,
      formatted: trimmed,
      error: 'Registration is restricted to Singapore (+65) phone numbers only.',
    };
  }

  const digitsOnly = trimmed.replace(/\D/g, '');
  let localDigits = '';
  if (trimmed.startsWith('+65')) {
    localDigits = trimmed.slice(3).replace(/\D/g, '');
  } else if (digitsOnly.startsWith('65') && digitsOnly.length === 10) {
    localDigits = digitsOnly.slice(2);
  } else {
    localDigits = digitsOnly;
  }

  if (trimmed.startsWith('0')) {
    return {
      valid: false,
      formatted: trimmed,
      error: 'Singapore phone numbers do not start with 0. Please enter an 8-digit Singapore number.',
    };
  }

  if (localDigits.length < 8) {
    return {
      valid: false,
      formatted: trimmed,
      error: 'Singapore phone numbers must have exactly 8 digits (e.g. +65 8123 4567).',
    };
  }

  if (localDigits.length > 8) {
    return {
      valid: false,
      formatted: trimmed,
      error: 'Singapore phone numbers cannot exceed 8 digits.',
    };
  }

  if (!/^[689]/.test(localDigits)) {
    return {
      valid: false,
      formatted: trimmed,
      error: 'Please enter a valid Singapore phone number starting with 8, 9, or 6.',
    };
  }

  const formatted = `+65 ${localDigits.slice(0, 4)} ${localDigits.slice(4)}`;
  return { valid: true, formatted };
}

export default function RegisterPage() {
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

  const [formData, setFormData] = useState<{
    role: 'Student' | 'Guest';
    firstName: string;
    lastName: string;
    personalEmail: string;
    phone: string;
    password: string;
    confirmPassword: string;
  }>({
    role: 'Student',
    firstName: '',
    lastName: '',
    personalEmail: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setFormData((prev) => ({ ...prev, phone: val }));
    if (phoneError) {
      setPhoneError(null);
    }
  };

  const handlePhoneBlur = () => {
    if (!formData.phone.trim()) return;
    const res = validateAndFormatSingaporePhone(formData.phone);
    if (res.valid) {
      setFormData((prev) => ({ ...prev, phone: res.formatted }));
      setPhoneError(null);
    } else {
      setPhoneError(res.error || 'Invalid Singapore phone number');
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      setErrorMessage('Please enter your first and last names.');
      return;
    }
    if (!formData.personalEmail.trim()) {
      setErrorMessage('Please enter your email address.');
      return;
    }

    const phoneCheck = validateAndFormatSingaporePhone(formData.phone);
    if (!phoneCheck.valid) {
      setErrorMessage(phoneCheck.error || 'Please enter a valid Singapore phone number (+65).');
      return;
    }

    if (formData.password !== formData.confirmPassword) {
      setErrorMessage('Passwords do not match.');
      return;
    }

    if (!isStrongPassword(formData.password)) {
      setErrorMessage(PASSWORD_RULE);
      return;
    }

    setLoading(true);
    try {
      await authApi.register({
        ...formData,
        phone: phoneCheck.formatted,
      });
      
      if (typeof window !== 'undefined') {
        sessionStorage.setItem('pendingOtpEmail', formData.personalEmail.trim());
      }

      router.push('/otp');
    } catch (err: any) {
      setErrorMessage(err.message || 'Registration failed. Please check your information.');
    } finally {
      setLoading(false);
    }
  };

  if (!authLoading && isAuthenticated) {
    return null;
  }

  const update = (key: keyof typeof formData) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setFormData((prev) => ({ ...prev, [key]: e.target.value }));

  return (
    <AuthLayout title="Create an account" intro="We will email you a code to confirm your address.">
      {errorMessage && (
        <div className="mb-5">
          <Notice notice={{ type: 'error', text: errorMessage }} />
        </div>
      )}

      <form onSubmit={handleRegister} className="space-y-5">
        <div>
          <label htmlFor="register-role" className="block mb-1.5 text-base font-semibold">
            I am a
          </label>
          <select
            id="register-role"
            value={formData.role}
            onChange={(e) => setFormData({ ...formData, role: e.target.value as 'Student' | 'Guest' })}
            className={`w-full ${field}`}
          >
            <option value="Student">Student</option>
            <option value="Guest">Visitor</option>
          </select>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
          <FormField id="first-name" label="First name" required autoComplete="given-name" value={formData.firstName} onChange={update('firstName')} />
          <FormField id="last-name" label="Last name" required autoComplete="family-name" value={formData.lastName} onChange={update('lastName')} />
        </div>

        <FormField id="register-email" label="Email address" type="email" required autoComplete="email" value={formData.personalEmail} onChange={update('personalEmail')} />

        <div>
          <FormField
            id="register-phone"
            label="Phone number"
            type="tel"
            required
            autoComplete="tel"
            value={formData.phone}
            onChange={handlePhoneChange}
            onBlur={handlePhoneBlur}
            hint="A Singapore number, for example +65 8123 4567"
          />
          {phoneError && (
            <p role="alert" className="mt-1.5 text-sm font-semibold text-rose-700 dark:text-rose-300">
              {phoneError}
            </p>
          )}
        </div>

        <FormField
          id="register-password"
          label="Password"
          type="password"
          required
          autoComplete="new-password"
          value={formData.password}
          onChange={update('password')}
          hint="At least 8 characters, with upper and lower case letters, a number and a symbol"
        />
        <FormField
          id="register-confirm"
          label="Password again"
          type="password"
          required
          autoComplete="new-password"
          value={formData.confirmPassword}
          onChange={update('confirmPassword')}
        />

        <p className="text-sm">
          This is a demo site. New accounts and everything in them are deleted once a day, after midnight Singapore time.
        </p>

        <button type="submit" disabled={loading} className={`w-full py-2.5 ${primaryButton}`}>
          {loading ? 'Creating account...' : 'Create account'}
        </button>
      </form>

      <p className="mt-5 text-base">
        Already have an account?{' '}
        <Link href="/" className="font-semibold underline underline-offset-4 hover:text-[#E12744]">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  );
}
