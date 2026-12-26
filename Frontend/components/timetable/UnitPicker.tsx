'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { LoadError, muted, primaryButton, secondaryButton } from '@/components/ui';
import { formatClassTime } from '@/lib/dateUtils';
import { timetableApi } from '@/lib/api';
import { TimetableUnit } from '@/lib/classSessions';

interface UnitPickerProps {
  onChanged: () => Promise<unknown>;
}

export default function UnitPicker({ onChanged }: UnitPickerProps) {
  const [units, setUnits] = useState<TimetableUnit[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [savingCode, setSavingCode] = useState<string | null>(null);
  const [message, setMessage] = useState('');

  const loadUnits = useCallback(async () => {
    try {
      setUnits(await timetableApi.getUnits());
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    loadUnits();
  }, [loadUnits]);

  const toggleUnit = async (unit: TimetableUnit) => {
    setSavingCode(unit.code);
    setMessage('');
    try {
      await timetableApi.setEnrolment(unit.code, !unit.enrolled);
      setUnits((current) =>
        current.map((item) => (item.code === unit.code ? { ...item, enrolled: !unit.enrolled } : item))
      );
      await onChanged();
    } catch (error) {
      setMessage(`${unit.code} was not changed. ${error instanceof Error ? error.message : 'Please try again.'}`);
    } finally {
      setSavingCode(null);
    }
  };

  return (
    <section
      id="unit-picker"
      aria-labelledby="unit-picker-title"
      className="p-5 rounded-md border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-neutral-900 space-y-4"
    >
      <div>
        <h2 id="unit-picker-title" className="text-xl font-bold">
          My units
        </h2>
        <p className={`text-base mt-1 max-w-3xl ${muted}`}>
          Your timetable, calendar and class check-in follow this list. It does not change your official enrolment.
        </p>
      </div>

      {message && (
        <p role="alert" className="text-sm font-semibold text-rose-800 dark:text-rose-200">
          {message}
        </p>
      )}

      {status === 'loading' && <p className="text-base">Loading units...</p>}
      {status === 'error' && <LoadError onRetry={loadUnits}>The units could not be loaded.</LoadError>}

      {status === 'ready' && (
        <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-12">
          {units.map((unit) => (
            <li
              key={unit.code}
              className="flex items-center justify-between gap-4 py-3 border-t border-neutral-200 dark:border-neutral-800"
            >
              <div className="min-w-0">
                <p className="text-base font-semibold break-words">
                  {unit.code}: {unit.name}
                </p>
                <p className={`text-sm ${muted}`}>{unit.sessions.map(formatClassTime).join(' and ')}</p>
              </div>
              <button
                type="button"
                onClick={() => toggleUnit(unit)}
                disabled={savingCode !== null}
                aria-label={`${unit.enrolled ? 'Remove' : 'Add'} ${unit.code}`}
                className={`shrink-0 ${unit.enrolled ? secondaryButton : primaryButton}`}
              >
                {unit.enrolled ? 'Remove' : 'Add'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
