'use client';

import React, { useState } from 'react';
import Dialog from '@/components/Dialog';
import { textButton } from '@/components/ui';

export interface CampusNewsArticle {
  id: string | number;
  title: string;
  desc?: string;
  summary?: string;
  body?: string;
  link?: string | null;
  image_url?: string | null;
  publishedAt?: string;
  author?: string;
}

interface CampusNewsWidgetProps {
  articles: CampusNewsArticle[];
}

const publishedDay = (publishedAt?: string) =>
  publishedAt ? new Date(publishedAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : '';

export default function CampusNewsWidget({ articles }: CampusNewsWidgetProps) {
  const [selectedArticle, setSelectedArticle] = useState<CampusNewsArticle | null>(null);

  return (
    <section aria-labelledby="notices-heading">
      <h2 id="notices-heading" className="text-xl font-bold mb-2">
        Notices
      </h2>

      {articles.length === 0 ? (
        <p className="text-base text-neutral-600 dark:text-neutral-300">No notices.</p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {articles.map((article) => (
            <li key={article.id} className="py-4 sm:grid sm:grid-cols-[7rem_1fr] sm:gap-6">
              <p className="text-sm">{publishedDay(article.publishedAt)}</p>
              <div className="min-w-0">
                <button
                  type="button"
                  onClick={() => setSelectedArticle(article)}
                  className="text-left text-base font-semibold hover:underline underline-offset-4 cursor-pointer break-words"
                >
                  {article.title}
                </button>
                <p className="mt-1 text-base text-neutral-700 dark:text-neutral-200 line-clamp-2">
                  {article.desc || article.summary || article.body}
                </p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {selectedArticle && (
        <Dialog
          title={selectedArticle.title}
          intro={publishedDay(selectedArticle.publishedAt)}
          onClose={() => setSelectedArticle(null)}
          size="max-w-xl"
        >
          <p className="text-base whitespace-pre-line">{selectedArticle.body || selectedArticle.desc || selectedArticle.summary}</p>
          {selectedArticle.link && (
            <a href={selectedArticle.link} target="_blank" rel="noopener noreferrer" className={`mt-5 inline-block ${textButton}`}>
              Read the full notice
            </a>
          )}
        </Dialog>
      )}
    </section>
  );
}
