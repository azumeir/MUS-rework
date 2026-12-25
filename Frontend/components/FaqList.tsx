import React from 'react';
import { ChevronDown } from '@/components/icons';
import { Faq } from '@/lib/faqs';

export default function FaqList({ faqs }: { faqs: Faq[] }) {
  return (
    <div className="divide-y divide-neutral-200 dark:divide-neutral-800 border-y border-neutral-200 dark:border-neutral-800">
      {faqs.map((faq) => (
        <details key={faq.id} className="group">
          <summary className="py-4 flex items-center justify-between gap-4 text-base font-semibold cursor-pointer list-none [&::-webkit-details-marker]:hidden hover:underline underline-offset-4">
            {faq.question}
            <ChevronDown size={18} className="group-open:rotate-180" />
          </summary>
          <p className="pb-4 max-w-2xl text-base text-neutral-700 dark:text-neutral-200">{faq.answer}</p>
        </details>
      ))}
    </div>
  );
}
