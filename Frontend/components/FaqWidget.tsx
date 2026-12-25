'use client';

import React, { useState } from 'react';
import { useConsent } from '@/context/ConsentContext';
import FaqModal from './FaqModal';

export default function FaqWidget() {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const { isBannerVisible } = useConsent();

  return (
    <>
      {!isBannerVisible && (
        <button
          type="button"
          onClick={() => setIsModalOpen(true)}
          aria-label="Open help"
          className="fixed z-30 bottom-5 right-5 px-4 py-2 rounded-md border border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-sm font-semibold hover:border-neutral-900 dark:hover:border-white cursor-pointer"
        >
          Help
        </button>
      )}
      <FaqModal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} />
    </>
  );
}
