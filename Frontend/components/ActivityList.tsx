import React from 'react';
import { parseActivity } from '@/lib/activity';
import { formatClock, formatDay } from '@/lib/dateUtils';
import { divided, muted } from '@/components/ui';

interface ActivityListProps {
  lines: string[];
  names: Record<string, string>;
  showDay?: boolean;
}

export default function ActivityList({ lines, names, showDay = false }: ActivityListProps) {
  return (
    <ol className={`text-base ${divided}`}>
      {lines.map((line, index) => {
        const entry = parseActivity(line);
        if (!entry) {
          return (
            <li key={index} className="py-2.5 break-words">
              {line}
            </li>
          );
        }
        const who = entry.userId ? names[entry.userId] || `Deleted account ${entry.userId}` : 'Not signed in';
        return (
          <li key={index} className="py-2.5 grid sm:grid-cols-[9rem_12rem_minmax(0,1fr)] sm:gap-4">
            <span className={`text-sm sm:text-base ${muted}`}>
              {[showDay && formatDay(entry.day, { day: 'numeric', month: 'short' }), formatClock(entry.time)]
                .filter(Boolean)
                .join(', ')}
            </span>
            <span className="truncate">{who}</span>
            <span className={entry.problem ? 'text-rose-700 dark:text-rose-300' : ''}>
              {entry.action}
              {entry.problem && `: failed, ${entry.problem}`}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
