import React from 'react';
import Link from 'next/link';
import FaqList from '@/components/FaqList';
import { page, PageHeader } from '@/components/ui';
import { FAQ_TOPICS, FAQS } from '@/lib/faqs';

export default function FaqPage() {
  return (
    <div className={page}>
      <PageHeader title="Help" />
      <div className="mt-8 max-w-3xl space-y-10">
        {FAQ_TOPICS.map((topic) => (
          <section key={topic} aria-label={topic}>
            <h2 className="mb-3 text-xl font-bold">{topic}</h2>
            <FaqList faqs={FAQS.filter((faq) => faq.topic === topic)} />
          </section>
        ))}
        <p className="text-base">
          Read{' '}
          <Link href="/privacy" className="font-semibold underline underline-offset-4 hover:text-[#E12744]">
            Privacy and terms
          </Link>
          , or tell staff about a problem from the Feedback page once you are signed in.
        </p>
      </div>
    </div>
  );
}
