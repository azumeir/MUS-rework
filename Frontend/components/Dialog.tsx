'use client';

import React, { useId } from 'react';
import { X } from '@/components/icons';
import { muted } from '@/components/ui';
import { useModalDialog } from '@/lib/useModalDialog';

interface DialogProps {
  title: string;
  intro?: React.ReactNode;
  onClose: () => void;
  size?: 'max-w-md' | 'max-w-lg' | 'max-w-xl' | 'max-w-2xl';
  children: React.ReactNode;
}

export default function Dialog({ title, intro, onClose, size = 'max-w-lg', children }: DialogProps) {
  const ref = useModalDialog();
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`m-auto w-[calc(100%-2rem)] ${size} max-h-[92vh] overflow-y-auto rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 text-inherit text-left shadow-xl backdrop:bg-black/60`}
    >
      <div className="p-5 sm:p-6">
        <div className="mb-5 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id={titleId} className="text-xl font-bold break-words">
              {title}
            </h2>
            {intro && <p className={`mt-1 text-base ${muted}`}>{intro}</p>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1 shrink-0 hover:text-[#E12744] cursor-pointer">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
