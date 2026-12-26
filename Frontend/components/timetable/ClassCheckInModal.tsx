'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Dialog from '@/components/Dialog';
import { FormField, muted, Notice, NoticeMessage, primaryButton, textButton } from '@/components/ui';
import { formatClassTime, formatDay } from '@/lib/dateUtils';
import { timetableApi } from '@/lib/api';
import { ClassSession, classQrValue, nextClassDate } from '@/lib/classSessions';

interface ClassCheckInModalProps {
  session: ClassSession;
  isStaff: boolean;
  isCheckedIn: boolean;
  onClose: () => void;
  onChanged: () => Promise<void>;
}

const formatTime = (value: string) => new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

export default function ClassCheckInModal({ session, isStaff, isCheckedIn, onClose, onChanged }: ClassCheckInModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [inputCode, setInputCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<NoticeMessage | null>(null);

  useEffect(() => {
    if (!session.checkInCode) return;
    let cancelled = false;
    const value = classQrValue(session.id, session.checkInCode);
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(value, { width: 260, margin: 2 }))
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      });
    return () => {
      cancelled = true;
    };
  }, [session.id, session.checkInCode]);

  const run = async (action: () => Promise<string>) => {
    setBusy(true);
    setFeedback(null);
    try {
      const message = await action();
      await onChanged();
      setFeedback({ type: 'success', text: message });
    } catch (error) {
      setFeedback({ type: 'error', text: error instanceof Error ? error.message : 'Please try again.' });
    } finally {
      setBusy(false);
    }
  };

  const handleOpenCheckIn = () =>
    run(async () => {
      await timetableApi.openCheckIn(session.id);
      return 'Check-in is open. Show this code to the class.';
    });

  const handleCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    run(async () => {
      const result = await timetableApi.checkIn({ classId: session.id, checkInCode: inputCode.trim().toUpperCase() });
      return result.message;
    });
  };

  const nextDate = nextClassDate(session.day);

  return (
    <Dialog
      title={`${session.code} check-in`}
      intro={`${session.name}, ${session.type.toLowerCase()}. ${session.day} ${formatClassTime(session.time)}, ${session.room}, ${session.building}.`}
      onClose={onClose}
    >
      <div className="space-y-5 text-base">
        <Notice notice={feedback} />

        {isStaff ? (
          <>
            {session.checkInOpen && session.checkInCode ? (
              <div className="text-center">
                {qrDataUrl && (
                  <img src={qrDataUrl} alt={`Check-in QR code for ${session.code}`} className="w-56 h-56 mx-auto rounded-sm" />
                )}
                <p className="mt-3 text-3xl font-bold">{session.checkInCode}</p>
                {session.checkInExpiresAt && <p className={muted}>Closes at {formatTime(session.checkInExpiresAt)}</p>}
              </div>
            ) : (
              <p>Check-in is closed. Opening it creates a new code that works for 2 hours.</p>
            )}
            <button type="button" onClick={handleOpenCheckIn} disabled={busy} className={`w-full ${primaryButton}`}>
              {busy ? 'Opening...' : session.checkInOpen ? 'Replace with a new code' : 'Open check-in'}
            </button>
          </>
        ) : isCheckedIn ? (
          <p>You are checked in to this class today.</p>
        ) : session.checkInOpen ? (
          <form onSubmit={handleCheckIn} className="flex items-end gap-3">
            <FormField
              id="class-code"
              label="Code shown by your lecturer"
              required
              autoComplete="off"
              maxLength={12}
              value={inputCode}
              onChange={(e) => setInputCode(e.target.value.toUpperCase())}
              className="flex-1 min-w-0"
            />
            <button type="submit" disabled={busy || !inputCode.trim()} className={`py-2.5 shrink-0 ${primaryButton}`}>
              {busy ? 'Checking...' : 'Check in'}
            </button>
          </form>
        ) : (
          <p>
            Check-in is not open yet. Your lecturer opens it during class and shows the code. You earn{' '}
            {session.attendancePoints} points.
          </p>
        )}

        {!isStaff && (
          <Link href={`/dashboard?date=${nextDate}`} onClick={onClose} className={`inline-block ${textButton}`}>
            See {formatDay(nextDate)} in my calendar
          </Link>
        )}
      </div>
    </Dialog>
  );
}
