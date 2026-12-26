'use client';

import React from 'react';
import { EventItem } from '@/lib/types';
import { formatClock, formatDay } from '@/lib/dateUtils';

interface EventsListProps {
  events: EventItem[];
  rsvpBusyId: number | null;
  onRsvp: (eventId: number, going: boolean) => void;
}

const placesText = (event: EventItem) => {
  const going = event.rsvp_count ?? 0;
  if (!event.capacity) return going ? `${going} going` : '';
  const left = Math.max(event.capacity - going, 0);
  return left === 0 ? 'Full' : `${left} of ${event.capacity} places left`;
};

export default function EventsList({ events, rsvpBusyId, onRsvp }: EventsListProps) {
  return (
    <section aria-labelledby="events-heading">
      <h2 id="events-heading" className="text-xl font-bold mb-2">
        Events
      </h2>

      {events.length === 0 ? (
        <p className="text-base text-neutral-600 dark:text-neutral-300">
          No upcoming events.
        </p>
      ) : (
        <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
          {events.map((event) => {
            const isFull = Boolean(event.capacity && !event.is_going && (event.rsvp_count ?? 0) >= event.capacity);
            return (
              <li key={event.id} className="py-5 sm:grid sm:grid-cols-[7rem_1fr_auto] sm:gap-6">
                <p className="text-sm font-semibold">
                  {formatDay(event.date)}
                  {event.start_time && <span className="block font-normal">{formatClock(event.start_time)}</span>}
                </p>
                <div className="mt-1 sm:mt-0 min-w-0">
                  <h3 className="text-base font-semibold break-words">{event.title}</h3>
                  <p className="text-sm text-neutral-600 dark:text-neutral-300">{event.venue}</p>
                  <p className="mt-2 text-base text-neutral-700 dark:text-neutral-200 break-words">{event.description}</p>
                </div>
                <div className="mt-3 sm:mt-0 flex sm:flex-col items-center sm:items-end gap-3 sm:gap-2">
                  <button
                    type="button"
                    onClick={() => onRsvp(event.id, !event.is_going)}
                    disabled={rsvpBusyId === event.id || isFull}
                    aria-label={`${event.is_going ? 'Cancel RSVP for' : 'RSVP to'} ${event.title}`}
                    className="px-4 py-2 rounded-md border border-neutral-400 dark:border-neutral-500 text-sm font-semibold hover:border-neutral-900 dark:hover:border-white disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    {event.is_going ? 'Cancel RSVP' : 'RSVP'}
                  </button>
                  <span className="text-sm text-neutral-600 dark:text-neutral-300">
                    {event.is_going ? 'You are going' : placesText(event)}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
