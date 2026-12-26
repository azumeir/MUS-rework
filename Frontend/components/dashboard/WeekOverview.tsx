'use client';

import React from 'react';
import Link from 'next/link';
import { formatClock, formatDay } from '@/lib/dateUtils';
import { toIsoDate } from '@/lib/classSessions';
import { PageTitle } from '@/components/ui';
import { CalendarEntry } from './CampusCalendar';

interface WeekOverviewProps {
  firstName: string;
  entries: CalendarEntry[];
  status: 'loading' | 'ready' | 'error';
  points: number | null;
  onBookStudyPod: () => void;
  onOpenPerks: () => void;
}

const DAYS_SHOWN = 7;

const isClass = (entry: CalendarEntry) => entry.type === 'class';
const unitCode = (entry: CalendarEntry) => entry.title.split(':')[0];
const className = (entry: CalendarEntry) => entry.title.slice(unitCode(entry).length + 1).trim();
const classLink = (entry: CalendarEntry) => `/timetable?class=${unitCode(entry)}&date=${entry.date}`;
const startsAt = (entry: CalendarEntry) => new Date(`${entry.date}T${entry.time || '00:00'}`);
const endsAt = (entry: CalendarEntry) => new Date(`${entry.date}T${entry.end_time || entry.time || '23:59'}`);

const nextDays = (now: Date) =>
  Array.from({ length: DAYS_SHOWN }, (_, offset) =>
    toIsoDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset))
  );

const leadIn = (entry: CalendarEntry, now: Date, [today, tomorrow]: string[]) => {
  const time = formatClock(entry.time || '00:00');
  if (startsAt(entry) <= now) return 'you have a class on now';
  if (entry.date === today) return `your next class is today at ${time}`;
  if (entry.date === tomorrow) return `your next class is tomorrow at ${time}`;
  return `your next class is on ${formatDay(entry.date, { weekday: 'long', day: 'numeric', month: 'long' })} at ${time}`;
};

export default function WeekOverview({
  firstName,
  entries,
  status,
  points,
  onBookStudyPod,
  onOpenPerks,
}: WeekOverviewProps) {
  const now = new Date();
  const days = nextDays(now);
  const sorted = [...entries].sort((a, b) => startsAt(a).getTime() - startsAt(b).getTime());
  const nextClass = sorted.find((entry) => isClass(entry) && endsAt(entry) > now);
  const week = days.map((date) => ({ date, items: sorted.filter((entry) => entry.date === date) }));
  const isWeekEmpty = week.every((day) => day.items.length === 0);

  const heading = nextClass
    ? className(nextClass)
    : status === 'loading'
    ? 'Loading your week'
    : status === 'error'
    ? 'Your week could not be loaded'
    : 'Add your units to see your classes here';

  const shortcut =
    'text-left underline decoration-white/50 underline-offset-4 hover:decoration-white cursor-pointer text-white';

  return (
    <>
      <PageTitle>Dashboard</PageTitle>
      <section aria-labelledby="next-class-heading" className="bg-[#E12744] dark:bg-[#8B2140] text-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-7 sm:py-9 flex flex-col lg:flex-row lg:items-end justify-between gap-8">
          <div className="max-w-3xl">
            <p className="text-base sm:text-lg text-white">
              {firstName}
              {nextClass ? `, ${leadIn(nextClass, now, days)}` : ''}
            </p>
            <h1 id="next-class-heading" className="mt-2 text-3xl sm:text-4xl font-bold leading-tight text-white text-balance">
              {heading}
            </h1>
            {nextClass && (
              <p className="mt-2 text-base sm:text-lg text-white">
                {[
                  unitCode(nextClass),
                  nextClass.location,
                  nextClass.end_time && `until ${formatClock(nextClass.end_time)}`,
                ]
                  .filter(Boolean)
                  .join(', ')}
              </p>
            )}
            {status === 'ready' && (
              <Link
                href={nextClass ? classLink(nextClass) : '/timetable'}
                className="mt-5 inline-block px-5 py-2.5 rounded-md bg-white text-[#8B2140] text-base font-semibold hover:bg-neutral-100"
              >
                {!nextClass ? 'Choose my units' : nextClass.date === days[0] ? 'Check in' : 'View class'}
              </Link>
            )}
          </div>

          <div className="flex flex-wrap lg:flex-col gap-x-6 gap-y-2 text-base shrink-0">
            <p className="w-full font-semibold text-white">
              {points === null ? 'Points unavailable' : `${points.toLocaleString()} reward points`}
            </p>
            <Link href="/qr" className={shortcut}>
              Show my campus pass
            </Link>
            <button type="button" onClick={onBookStudyPod} className={shortcut}>
              Book a study pod
            </button>
            <button type="button" onClick={onOpenPerks} className={shortcut}>
              Guild offers
            </button>
          </div>
        </div>
      </section>

      {status === 'ready' && (
        <section aria-labelledby="week-heading" className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 pt-10">
          <div className="flex items-baseline justify-between gap-4 mb-4">
            <h2 id="week-heading" className="text-xl font-bold">
              Next 7 days
            </h2>
            <Link href="/timetable" className="text-sm font-semibold underline underline-offset-4 hover:text-[#E12744]">
              Full timetable
            </Link>
          </div>

          {isWeekEmpty ? (
            <p className="text-base text-neutral-600 dark:text-neutral-300">
              Nothing scheduled. Classes, deadlines and study pod bookings appear here.
            </p>
          ) : (
            <ol className="lg:grid lg:grid-cols-7 bg-white dark:bg-neutral-900 border border-neutral-300 dark:border-neutral-700 rounded-md divide-y lg:divide-y-0 lg:divide-x divide-neutral-200 dark:divide-neutral-800">
              {week.map(({ date, items }, index) => (
                <li key={date} className={`p-4 lg:p-3 lg:min-h-44 ${items.length === 0 ? 'hidden lg:block' : ''}`}>
                  <h3 className={`text-sm mb-3 ${index === 0 ? 'font-bold' : 'font-medium'}`}>
                    {index === 0 ? 'Today' : formatDay(date, { weekday: 'short', day: 'numeric' })}
                  </h3>
                  <ul className="space-y-2">
                    {items.map((entry, itemIndex) => {
                      const details = (
                        <>
                          <span className="block text-sm font-semibold break-words">
                            {isClass(entry) ? unitCode(entry) : entry.title}
                          </span>
                          {entry.time && <span className="block text-sm">{formatClock(entry.time)}</span>}
                          {entry.room && <span className="block text-sm break-words">{entry.room}</span>}
                        </>
                      );
                      return (
                        <li key={`${entry.title}-${itemIndex}`}>
                          {isClass(entry) ? (
                            <Link
                              href={classLink(entry)}
                              title={className(entry)}
                              className="block p-2 rounded-sm bg-[#8B2140]/10 text-[#6D1A32] hover:bg-[#8B2140]/20 dark:bg-[#8B2140]/50 dark:text-rose-100"
                            >
                              {details}
                            </Link>
                          ) : (
                            <div className="p-2 rounded-sm bg-neutral-100 text-neutral-800 dark:bg-neutral-800 dark:text-neutral-100">
                              {details}
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </>
  );
}
