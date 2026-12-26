'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { eventsApi } from '@/lib/api';
import { EventItem } from '@/lib/types';
import { formatClock, formatDay } from '@/lib/dateUtils';
import { emailEnabled } from '@/lib/features';
import { muted, page, PageTitle } from '@/components/ui';

export default function GuestDashboardPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadPublicEvents();
  }, []);

  const loadPublicEvents = async () => {
    try {
      const data = await eventsApi.getAll();
      setEvents(data.filter((event) => !event.is_past).reverse());
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <PageTitle>Visitors</PageTitle>
      <section aria-labelledby="visitor-heading" className="bg-[#E12744] dark:bg-[#8B2140] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-12">
          <h1 id="visitor-heading" className="text-3xl sm:text-4xl font-bold">
            Visiting Murdoch University
          </h1>
          <p className="mt-2 max-w-2xl text-base sm:text-lg">
            See what is on this month and what the campus shop sells.
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-6">
            <Link
              href="/merchandise"
              className="px-5 py-2.5 rounded-md bg-white text-[#8B2140] text-base font-semibold hover:bg-neutral-100"
            >
              Browse merchandise
            </Link>
            {emailEnabled && (
              <Link href="/register" className="text-base underline decoration-white/50 underline-offset-4 hover:decoration-white">
                Create an account
              </Link>
            )}
          </div>
        </div>
      </section>

      <section aria-labelledby="public-events-heading" className={page}>
        <h2 id="public-events-heading" className="text-xl font-bold mb-2">
          Upcoming events
        </h2>
        {events.length === 0 ? (
          <p className="text-base">
            {loading
              ? 'Loading events...'
              : failed
              ? 'Events could not be loaded. Refresh the page to try again.'
              : 'No upcoming events.'}
          </p>
        ) : (
          <ul className="max-w-4xl divide-y divide-neutral-200 dark:divide-neutral-800">
            {events.map((event) => (
              <li key={event.id} className="py-5 sm:grid sm:grid-cols-[7rem_1fr] sm:gap-6">
                <p className="text-sm font-semibold">
                  {formatDay(event.date)}
                  {event.start_time && <span className="block font-normal">{formatClock(event.start_time)}</span>}
                </p>
                <div className="mt-1 sm:mt-0 min-w-0">
                  <h3 className="text-base font-semibold break-words">{event.title}</h3>
                  <p className={`text-sm ${muted}`}>{event.venue}</p>
                  <p className="mt-2 text-base break-words">{event.description}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
