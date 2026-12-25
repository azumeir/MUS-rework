'use client';

import React from 'react';
import { useConsent } from '@/context/ConsentContext';
import { secondaryButton } from '@/components/ui';

export default function PrivacyChoicesButton() {
  const { openPreferences } = useConsent();
  return (
    <button type="button" onClick={openPreferences} className={secondaryButton}>
      Change my privacy choices
    </button>
  );
}
