'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import RoleGuard from '@/components/RoleGuard';
import { LoadError, muted, page, PageHeader, primaryButton, secondaryButton, Tabs } from '@/components/ui';
import ClassCheckInModal from '@/components/timetable/ClassCheckInModal';
import UnitPicker from '@/components/timetable/UnitPicker';
import { useAuth } from '@/context/AuthContext';
import { timetableApi } from '@/lib/api';
import { ClassSession, nextClassDate } from '@/lib/classSessions';
import { formatClassTime } from '@/lib/dateUtils';

const EXPORT_WEEKS = 12;

const generateIcsCalendar = (sessions: ClassSession[]): string => {
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);

  const parseTime = (dateStr: string, timeStr: string): string => {
    const [rawTime, meridiem] = timeStr.trim().split(' ');
    const [rawH, rawM] = rawTime.split(':').map(Number);
    let h = rawH;
    if (meridiem?.toUpperCase() === 'PM' && h < 12) h += 12;
    if (meridiem?.toUpperCase() === 'AM' && h === 12) h = 0;
    const [year, month, day] = dateStr.split('-');
    return `${year}${month}${day}T${pad(h)}${pad(rawM)}00`;
  };

  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Murdoch University//MUSEngage Academic Timetable//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:Murdoch Academic Timetable',
    'X-WR-TIMEZONE:Australia/Perth',
  ];

  sessions.forEach((s) => {
    const sessionDate = nextClassDate(s.day);
    const [startTimeStr, endTimeStr] = s.time.split(' - ');
    const dtStart = parseTime(sessionDate, startTimeStr);
    const dtEnd = parseTime(sessionDate, endTimeStr);
    const uid = `${s.id}-${sessionDate.replace(/-/g, '')}@murdoch.edu.au`;
    const cleanLocation = `${s.room}, ${s.building}, Murdoch University`.replace(/,/g, '\\,');
    const cleanSummary = `${s.code}: ${s.name} (${s.type})`.replace(/,/g, '\\,');
    const cleanDesc = `Unit: ${s.code}\\nClass: ${s.name}\\nType: ${s.type}${s.instructor ? `\\nInstructor: ${s.instructor}` : ''}\\nAttendance: ${s.attendancePoints} Points`;

    lines.push(
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Australia/Perth:${dtStart}`,
      `DTEND;TZID=Australia/Perth:${dtEnd}`,
      `SUMMARY:${cleanSummary}`,
      `DESCRIPTION:${cleanDesc}`,
      `LOCATION:${cleanLocation}`,
      'STATUS:CONFIRMED',
      `RRULE:FREQ=WEEKLY;COUNT=${EXPORT_WEEKS}`,
      'END:VEVENT'
    );
  });

  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
};

const WEEKDAYS: ClassSession['day'][] = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
type DayTab = 'All' | ClassSession['day'];
const DAY_TABS: { id: DayTab; label: string }[] = [
  { id: 'All', label: 'Full week' },
  ...WEEKDAYS.map((day) => ({ id: day, label: day })),
];

export default function TimetablePage() {
  const [selectedDay, setSelectedDay] = useState<DayTab>('All');
  const [exported, setExported] = useState(false);
  const [activeClassId, setActiveClassId] = useState<string | null>(null);
  const [checkedInIds, setCheckedInIds] = useState<Set<string>>(new Set());
  const [sessions, setSessions] = useState<ClassSession[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [unitsToggled, setUnitsToggled] = useState<boolean | null>(null);
  const { isAuthenticated, role } = useAuth();
  const isStaff = /staff|admin/i.test(role || '');

  const loadTimetable = useCallback(async () => {
    try {
      const [classes, attendance] = await Promise.all([timetableApi.getClasses(), timetableApi.getMyAttendance()]);
      setSessions(classes);
      setCheckedInIds(
        new Set(
          attendance
            .filter((row: { is_today: boolean }) => row.is_today)
            .map((row: { class_id: string }) => row.class_id)
        )
      );
      setStatus('ready');
      return classes as ClassSession[];
    } catch {
      setStatus('error');
      return [];
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    loadTimetable().then((classes) => {
      const params = new URLSearchParams(window.location.search);
      const requested = params.get('class')?.toLowerCase();
      const matches = classes.filter((s) => String(s.id) === requested || s.code.toLowerCase() === requested);
      const target = matches.find((s) => nextClassDate(s.day) === params.get('date')) ?? matches[0];
      if (target) {
        setSelectedDay(target.day);
        setActiveClassId(target.id);
      }
    });
  }, [isAuthenticated, loadTimetable]);

  const hasNoUnits = !isStaff && status === 'ready' && sessions.length === 0;
  const showUnits = !isStaff && (unitsToggled ?? hasNoUnits);

  const activeSession = sessions.find((s) => s.id === activeClassId);

  const filteredSessions = sessions.filter(
    (item) => selectedDay === 'All' || item.day === selectedDay
  );

  const handleExportSchedule = () => {
    try {
      const icsContent = generateIcsCalendar(sessions);
      const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.setAttribute('download', 'murdoch_timetable.ics');
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      setExported(true);
    } catch (err) {
      console.error('Failed to export .ics calendar:', err);
    }
  };

  return (
    <RoleGuard allowedRoles={['Student', 'Staff', 'Admin', 'Master Admin']}>
      <div className={`${page} space-y-8`}>
        <PageHeader title="Timetable" intro={isStaff ? undefined : 'Check in during class to earn points. A button appears here when your lecturer opens it.'}>
          {!isStaff && (
            <button
              type="button"
              onClick={() => setUnitsToggled(!showUnits)}
              aria-expanded={showUnits}
              aria-controls="unit-picker"
              className={secondaryButton}
            >
              {showUnits ? 'Hide my units' : 'My units'}
            </button>
          )}
          <button
            type="button"
            onClick={handleExportSchedule}
            disabled={sessions.length === 0}
            title={`Adds the next ${EXPORT_WEEKS} weeks to your calendar app`}
            className={secondaryButton}
          >
            {exported ? 'Exported' : 'Export to calendar'}
          </button>
          <Link href="/qr" className={primaryButton}>
            Scan class code
          </Link>
        </PageHeader>

        {showUnits && <UnitPicker onChanged={() => { setUnitsToggled(true); return loadTimetable(); }} />}

        {sessions.length > 0 && <Tabs tabs={DAY_TABS} active={selectedDay} onChange={setSelectedDay} />}

        {status === 'loading' ? (
          <p className="text-base">Loading your timetable...</p>
        ) : status === 'error' ? (
          <LoadError onRetry={loadTimetable}>The timetable could not be loaded.</LoadError>
        ) : hasNoUnits ? (
          <p className="text-base">Add your units above and your classes will appear here.</p>
        ) : (
          filteredSessions.length === 0 && <p className="text-base">No classes on this day.</p>
        )}

        {WEEKDAYS.map((day) => ({ day, classes: filteredSessions.filter((session) => session.day === day) }))
          .filter(({ classes }) => classes.length > 0)
          .map(({ day, classes }) => (
            <section key={day} aria-labelledby={`${day}-heading`}>
              <h2 id={`${day}-heading`} className="text-xl font-bold mb-2">
                {day}
              </h2>
              <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
                {classes.map((session) => {
                  const isCheckedIn = checkedInIds.has(session.id);
                  return (
                    <li key={session.id} className="py-4 sm:grid sm:grid-cols-[11rem_1fr_auto] sm:gap-6">
                      <p className="text-base font-semibold">{formatClassTime(session.time)}</p>
                      <div className="mt-1 sm:mt-0 min-w-0">
                        <h3 className="text-base font-semibold break-words">
                          {session.code}: {session.name}
                        </h3>
                        <p className={`text-base ${muted}`}>
                          {session.type}, {session.room}, {session.building}
                        </p>
                        {session.instructor && <p className={`text-sm ${muted}`}>{session.instructor}</p>}
                      </div>
                      <div className="mt-3 sm:mt-0 flex sm:flex-col items-center sm:items-end gap-3 sm:gap-2">
                        {(isStaff || (session.checkInOpen && !isCheckedIn)) && (
                          <button
                            type="button"
                            onClick={() => setActiveClassId(session.id)}
                            className={isStaff ? secondaryButton : primaryButton}
                          >
                            {isStaff ? 'Manage check-in' : 'Check in'}
                          </button>
                        )}
                        {(isStaff || isCheckedIn || session.checkInOpen) && (
                          <span
                            className={`text-sm ${
                              isCheckedIn || session.checkInOpen
                                ? 'font-semibold text-emerald-800 dark:text-emerald-300'
                                : muted
                            }`}
                          >
                            {isCheckedIn
                              ? 'Checked in today'
                              : session.checkInOpen
                              ? `Open now, ${session.attendancePoints} points`
                              : 'Closed'}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}

        {activeSession && (
          <ClassCheckInModal
            key={activeSession.id}
            session={activeSession}
            isStaff={isStaff}
            isCheckedIn={checkedInIds.has(activeSession.id)}
            onClose={() => setActiveClassId(null)}
            onChanged={async () => {
              await loadTimetable();
            }}
          />
        )}
      </div>
    </RoleGuard>
  );
}
