'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { eventsApi } from '@/lib/api';
import { Competition } from '@/lib/types';
import { formatDay } from '@/lib/dateUtils';

export default function OpenCompetition() {
  const [competition, setCompetition] = useState<Competition | null>(null);
  const [joining, setJoining] = useState(false);
  const [message, setMessage] = useState('');

  const loadCompetition = useCallback(async () => {
    try {
      const competitions = await eventsApi.getCompetitions();
      setCompetition(competitions.find((c) => c.isOpen) ?? null);
    } catch {
      setCompetition(null);
    }
  }, []);

  useEffect(() => {
    loadCompetition();
  }, [loadCompetition]);

  if (!competition) return null;

  const handleJoin = async () => {
    setJoining(true);
    try {
      const result = await eventsApi.registerCompetition({ competitionId: competition.id });
      setMessage(result.message);
      await loadCompetition();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'You could not be registered. Please try again.');
    } finally {
      setJoining(false);
    }
  };

  const { title, venue, due, rewardPoints, participantsCount, max_participants: places, isRegistered } = competition;
  const dueDate = due?.match(/^\d{4}-\d{2}-\d{2}/)?.[0];

  return (
    <section aria-labelledby="competition-heading">
      <h2 id="competition-heading" className="text-xl font-bold mb-3">
        Open competition
      </h2>
      <h3 className="text-base font-semibold break-words">{title}</h3>
      <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">
        {[
          venue,
          dueDate && `closes ${formatDay(dueDate)}`,
          `${participantsCount}${places ? ` of ${places}` : ''} joined`,
          rewardPoints > 0 && `${rewardPoints} points for taking part`,
        ]
          .filter(Boolean)
          .join(', ')}
      </p>
      <button
        type="button"
        onClick={handleJoin}
        disabled={joining || isRegistered}
        className="mt-3 px-4 py-2 rounded-md border border-neutral-400 dark:border-neutral-500 text-sm font-semibold hover:border-neutral-900 dark:hover:border-white disabled:opacity-60 disabled:cursor-default cursor-pointer"
      >
        {isRegistered ? 'You have joined' : joining ? 'Joining...' : 'Join'}
      </button>
      {message && (
        <p role="status" className="mt-2 text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
