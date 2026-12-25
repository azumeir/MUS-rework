'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { useConsent } from '@/context/ConsentContext';
import { ConsentPreferences } from '@/lib/types';
import Dialog from '@/components/Dialog';
import { muted, primaryButton, secondaryButton } from '@/components/ui';

const CHOICES: { key: keyof ConsentPreferences; label: string; detail: string }[] = [
  { key: 'essential', label: 'Essential', detail: 'Keeps you signed in and remembers your cart. Always on.' },
  { key: 'analytics', label: 'Usage statistics', detail: 'Which pages people use.' },
  { key: 'email', label: 'Email updates', detail: 'Campus news and reminders. Sign-in codes are always sent.' },
  { key: 'payment', label: 'Payment details', detail: 'The shop takes no payments online.' },
  { key: 'ai', label: 'Personal suggestions', detail: 'Events and posts picked for you.' },
];

const ESSENTIAL_ONLY: ConsentPreferences = {
  essential: true,
  analytics: false,
  email: false,
  payment: false,
  ai: false,
};

export default function ConsentBanner() {
  const {
    isBannerVisible,
    acceptAll,
    savePreferences,
    showPreferencesModal,
    setShowPreferencesModal,
    consent,
  } = useConsent();

  const [formState, setFormState] = useState<ConsentPreferences>({
    essential: true,
    analytics: consent?.analytics ?? false,
    email: consent?.email ?? false,
    payment: consent?.payment ?? false,
    ai: consent?.ai ?? false,
  });

  const [isSaving, setIsSaving] = useState(false);

  // Synchronize local form state whenever stored consent changes or when modal is opened
  useEffect(() => {
    if (showPreferencesModal) {
      setFormState({
        essential: true,
        analytics: consent?.analytics ?? false,
        email: consent?.email ?? false,
        payment: consent?.payment ?? false,
        ai: consent?.ai ?? false,
      });
    }
  }, [consent, showPreferencesModal]);

  const handleSaveModal = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await savePreferences(formState);
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <>
      {isBannerVisible && !showPreferencesModal && (
        <aside
          aria-label="Cookies and privacy"
          className="fixed bottom-0 inset-x-0 z-40 border-t border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900"
        >
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
            <p className="max-w-3xl text-base">
              We use your browser to keep you signed in and remember your cart. You choose what else is allowed.{' '}
              <Link href="/privacy" className="font-semibold underline underline-offset-4 hover:text-[#E12744]">
                Privacy and terms
              </Link>
            </p>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button type="button" onClick={() => setShowPreferencesModal(true)} className={secondaryButton}>
                Choose
              </button>
              <button type="button" onClick={() => savePreferences(ESSENTIAL_ONLY)} className={secondaryButton}>
                Essential only
              </button>
              <button type="button" onClick={acceptAll} className={secondaryButton}>
                Accept all
              </button>
            </div>
          </div>
        </aside>
      )}

      {showPreferencesModal && (
        <Dialog
          title="Privacy choices"
          intro="Only the first one is used today. We keep your answers in case the others are added."
          onClose={() => setShowPreferencesModal(false)}
        >
          <form onSubmit={handleSaveModal}>
            <div className="mb-5 divide-y divide-neutral-200 dark:divide-neutral-800">
              {CHOICES.map(({ key, label, detail }) => (
                <label key={key} className="py-3 flex items-start justify-between gap-6">
                  <span className="text-base font-semibold">
                    {label}
                    <span className={`block text-sm font-normal ${muted}`}>{detail}</span>
                  </span>
                  <input
                    type="checkbox"
                    checked={formState[key]}
                    disabled={key === 'essential'}
                    onChange={(e) => setFormState({ ...formState, [key]: e.target.checked })}
                    className="mt-1 w-5 h-5 accent-[#E12744] shrink-0"
                  />
                </label>
              ))}
            </div>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setShowPreferencesModal(false)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={isSaving} className={primaryButton}>
                {isSaving ? 'Saving...' : 'Save choices'}
              </button>
            </div>
          </form>
        </Dialog>
      )}
    </>
  );
}
