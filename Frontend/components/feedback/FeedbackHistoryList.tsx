'use client';

import React from 'react';
import { FeedbackSubmission } from '@/lib/types';
import { FEEDBACK_TOPICS } from '@/lib/feedback';
import { formatWhen } from '@/lib/dateUtils';
import { muted } from '@/components/ui';

const STATUS_LABELS: Record<string, string> = {
  pending: 'Pending',
  in_review: 'In review',
  resolved: 'Resolved',
  skipped: 'Closed',
};

interface FeedbackHistoryListProps {
  submissions: FeedbackSubmission[];
  status: 'loading' | 'ready' | 'error';
}

export default function FeedbackHistoryList({ submissions, status }: FeedbackHistoryListProps) {
  return (
    <section aria-labelledby="feedback-history-heading" className="min-w-0">
      <h2 id="feedback-history-heading" className="text-xl font-bold mb-2">
        Sent by you
      </h2>
      {status === 'loading' ? (
        <p className="text-base">Loading your feedback...</p>
      ) : status === 'error' ? (
        <p role="alert" className="text-base">
          Your feedback could not be loaded. Refresh the page to try again.
        </p>
      ) : submissions.length === 0 ? (
        <p className={`text-base ${muted}`}>Nothing yet. Replies from staff appear here.</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {submissions.map((item) => (
            <li key={item.id} className="py-4">
              <h3 className="text-base font-semibold">{FEEDBACK_TOPICS[item.category] || item.category}</h3>
              <p className={`text-sm ${muted}`}>
                {[
                  STATUS_LABELS[item.status || 'pending'] || item.status,
                  item.createdAt && formatWhen(item.createdAt),
                  item.rating && `rated ${item.rating} out of 5`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
              <p className="mt-2 text-base line-clamp-4 break-words">{item.message}</p>
              {item.moderatorResponse && (
                <div className="mt-3 pl-4 border-l-2 border-[#E12744] text-base">
                  <p className="font-semibold">Reply from staff</p>
                  <p className="whitespace-pre-wrap break-words">{item.moderatorResponse}</p>
                </div>
              )}
              {item.attachmentBase64 &&
                (item.attachmentMimeType?.startsWith('image/') ? (
                  <img src={item.attachmentBase64} alt="Your attachment" className="mt-3 h-24 w-auto max-w-full rounded-sm" />
                ) : (
                  <p className={`mt-2 text-sm ${muted}`}>Attached: {item.attachmentOriginalName}</p>
                ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
