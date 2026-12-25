'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import Dialog from '@/components/Dialog';
import FaqList from '@/components/FaqList';
import { textButton } from '@/components/ui';
import { FAQS, FaqTopic } from '@/lib/faqs';

interface FaqModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const topicFor = (pathname: string): FaqTopic => {
  if (pathname.startsWith('/merchandise')) return 'Merchandise';
  if (pathname.startsWith('/qr')) return 'Pass and offers';
  if (/^\/(dashboard|timetable|community)/.test(pathname)) return 'Classes and events';
  return 'Signing in';
};

export default function FaqModal({ isOpen, onClose }: FaqModalProps) {
  const topic = topicFor(usePathname());

  if (!isOpen) return null;

  return (
    <Dialog title={`Help: ${topic.toLowerCase()}`} onClose={onClose} size="max-w-md">
      <FaqList faqs={FAQS.filter((faq) => faq.topic === topic)} />
      <Link href="/faq" onClick={onClose} className={`mt-4 inline-block ${textButton}`}>
        All help topics
      </Link>
    </Dialog>
  );
}
