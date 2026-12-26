'use client';

import React from 'react';
import { PollItem } from '@/lib/types';

interface ActivePollsWidgetProps {
  polls: PollItem[];
  votedPolls: Record<number, number>;
  busyPollId: number | null;
  onVote: (pollId: number, optionId: number) => void;
}

export default function ActivePollsWidget({
  polls,
  votedPolls,
  busyPollId,
  onVote,
}: ActivePollsWidgetProps) {
  return (
    <section aria-labelledby="active-polls-heading">
      <h2 id="active-polls-heading" className="text-xl font-bold mb-3">
        Polls
      </h2>

      {polls.length === 0 ? (
        <p className="text-base text-neutral-600 dark:text-neutral-300">No open polls.</p>
      ) : (
        <div className="space-y-8">
          {polls.map((poll) => {
            const userChoice = votedPolls[poll.id] ?? poll.userVotedOptionId;
            return (
              <div key={poll.id}>
                <h3 className="text-base font-semibold">{poll.title}</h3>
                {poll.description && (
                  <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">{poll.description}</p>
                )}
                <div className="mt-3 space-y-2">
                  {poll.options.map((option) => {
                    const isVoted = userChoice != null && Number(userChoice) === Number(option.id);
                    const share =
                      option.percentage ??
                      option.percent ??
                      (poll.totalVotes ? Math.round(((option.vote_count || 0) / poll.totalVotes) * 100) : 0);
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={(e) => e.detail < 2 && onVote(Number(poll.id), Number(option.id))}
                        disabled={busyPollId === poll.id}
                        aria-pressed={isVoted}
                        className={`relative w-full overflow-hidden text-left px-3 py-2 rounded-md border text-sm cursor-pointer ${
                          isVoted
                            ? 'border-[#E12744] font-semibold'
                            : 'border-neutral-300 dark:border-neutral-600 hover:border-neutral-900 dark:hover:border-white'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`absolute inset-y-0 left-0 ${isVoted ? 'bg-[#E12744]/15' : 'bg-neutral-200 dark:bg-neutral-700'}`}
                          style={{ width: `${share}%` }}
                        />
                        <span className="relative flex justify-between gap-3">
                          <span className="break-words min-w-0">{option.name}</span>
                          {Boolean(poll.totalVotes) && <span>{share}%</span>}
                        </span>
                      </button>
                    );
                  })}
                </div>
                <p className="mt-2 text-sm text-neutral-600 dark:text-neutral-300">
                  {poll.totalVotes || 0} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                  {userChoice != null ? '. Select your answer again to remove it.' : ''}
                </p>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
