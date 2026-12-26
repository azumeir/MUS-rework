'use client';

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { useConsent } from '@/context/ConsentContext';
import { emailEnabled } from '@/lib/features';
import { usersApi } from '@/lib/api';
import Dialog from '@/components/Dialog';
import { FormField, muted, Notice, NoticeMessage, primaryButton, secondaryButton } from '@/components/ui';

interface UserSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function UserSettingsModal({ isOpen, onClose }: UserSettingsModalProps) {
  const { user, setUser } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { openPreferences } = useConsent();

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [initialValues, setInitialValues] = useState({
    firstName: '',
    lastName: '',
    phone: '',
  });
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<NoticeMessage | null>(null);

  useEffect(() => {
    if (user) {
      const initFirst = user.firstName || user.name?.split(' ')[0] || '';
      const initLast = user.lastName || user.name?.split(' ').slice(1).join(' ') || '';
      const initPhone = user.phone || '';

      setFirstName(initFirst);
      setLastName(initLast);
      setPhone(initPhone);
      setInitialValues({
        firstName: initFirst,
        lastName: initLast,
        phone: initPhone,
      });
    }
  }, [user, isOpen]);

  const hasChanges =
    firstName.trim() !== initialValues.firstName.trim() ||
    lastName.trim() !== initialValues.lastName.trim() ||
    phone.trim() !== initialValues.phone.trim();

  useEffect(() => {
    if (!isOpen) setFeedback(null);
  }, [isOpen]);

  if (!isOpen || !user) return null;

  const displayName = [firstName, lastName].filter(Boolean).join(' ') || user.name || user.email.split('@')[0];
  const handleSaveProfile = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!hasChanges || saving) return;

    setSaving(true);
    setFeedback(null);

    try {
      await usersApi.updateProfile(user.id, {
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
      });

      const updatedUser = {
        ...user,
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        name: [firstName.trim(), lastName.trim()].filter(Boolean).join(' '),
        phone: phone.trim(),
      };

      setUser(updatedUser);
      localStorage.setItem('musAuthUser', JSON.stringify(updatedUser));
      setInitialValues({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        phone: phone.trim(),
      });
      setFeedback({ type: 'success', text: 'Your details were saved.' });
    } catch (err: any) {
      setFeedback({ type: 'error', text: err.message || 'Your details were not saved.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      title={displayName}
      intro={[user.role, user.studentId && `ID ${user.studentId}`, user.email].filter(Boolean).join(', ')}
      onClose={onClose}
      size="max-w-xl"
    >
      <form onSubmit={handleSaveProfile} className="space-y-5">
        <Notice notice={feedback && !(feedback.type === 'success' && hasChanges) ? feedback : null} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
          <FormField id="account-first-name" label="First name" required maxLength={100} value={firstName} onChange={(e) => setFirstName(e.target.value)} />
          <FormField id="account-last-name" label="Last name" maxLength={100} value={lastName} onChange={(e) => setLastName(e.target.value)} />
        </div>
        <FormField id="account-phone" label="Phone number" type="tel" maxLength={30} value={phone} onChange={(e) => setPhone(e.target.value)} />
        <button type="submit" disabled={!hasChanges || saving} className={primaryButton}>
          {saving ? 'Saving...' : 'Save changes'}
        </button>
      </form>

      <div className="mt-6 pt-5 border-t border-neutral-200 dark:border-neutral-800 space-y-4 text-base">
        <div className="flex items-center justify-between gap-4">
          <p>Appearance</p>
          <button type="button" onClick={toggleTheme} className={secondaryButton}>
            {theme === 'light' ? 'Use dark mode' : 'Use light mode'}
          </button>
        </div>
        <div className="flex items-center justify-between gap-4">
          <p>Privacy</p>
          <button
            type="button"
            onClick={() => {
              onClose();
              openPreferences();
            }}
            className={secondaryButton}
          >
            Change privacy choices
          </button>
        </div>
        {emailEnabled && (
          <p className={muted}>To change your password, sign out and choose Forgot password on the sign-in page.</p>
        )}
      </div>
    </Dialog>
  );
}
