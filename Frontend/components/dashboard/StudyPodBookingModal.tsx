'use client';

import React, { useState, useEffect, useCallback, useRef } from 'react';
import Dialog from '@/components/Dialog';
import { divided, LoadError, muted, Notice, primaryButton, secondaryButton, SelectField, textButton } from '@/components/ui';
import { COPY_FAILED, copyText } from '@/lib/clipboard';
import { studyPodsApi } from '@/lib/api';
import { StudyPod, StudyPodReservation, StudyPodSlot } from '@/lib/types';
import { toIsoDate } from '@/lib/classSessions';
import { formatDay } from '@/lib/dateUtils';

interface StudyPodBookingModalProps {
  isOpen: boolean;
  onClose: () => void;
  onBookingComplete?: (res: StudyPodReservation) => void;
  onBookingCancelled?: (id: number) => void;
}

const BOOKING_DAYS = 14;

const upcomingDates = () =>
  Array.from({ length: BOOKING_DAYS }, (_, offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    return {
      value: toIsoDate(date),
      label: `${date.toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' })}${offset === 0 ? ' (today)' : ''}`,
    };
  });

export default function StudyPodBookingModal({
  isOpen,
  onClose,
  onBookingComplete,
  onBookingCancelled,
}: StudyPodBookingModalProps) {
  const [buildingFilter, setBuildingFilter] = useState<'All' | 'Boola Katitjin' | 'Library'>('All');
  const [selectedDate, setSelectedDate] = useState(() => toIsoDate(new Date()));
  const [selectedSlot, setSelectedSlot] = useState('');
  const [selectedPodId, setSelectedPodId] = useState('');

  const [pods, setPods] = useState<StudyPod[]>([]);
  const [timeSlots, setTimeSlots] = useState<string[]>([]);
  const [closedSlots, setClosedSlots] = useState<string[]>([]);
  const [existingReservations, setExistingReservations] = useState<StudyPodSlot[]>([]);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [submitting, setSubmitting] = useState(false);
  const [confirmedBooking, setConfirmedBooking] = useState<{
    bookingRef: string;
    pod: StudyPod;
    date: string;
    slot: string;
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [copiedRef, setCopiedRef] = useState('');

  const latestRequestRef = useRef(0);
  const loadPodData = useCallback(async () => {
    const request = ++latestRequestRef.current;
    try {
      const res = await studyPodsApi.getPods({ date: selectedDate });
      if (request !== latestRequestRef.current) return;
      setPods(res.pods);
      setTimeSlots(res.timeSlots);
      setClosedSlots(res.closedSlots);
      setExistingReservations(res.reservations);
      setSelectedPodId((current) => current || res.pods[0]?.podId || '');
      setSelectedSlot((current) =>
        current && !res.closedSlots.includes(current)
          ? current
          : res.timeSlots.find((slot: string) => !res.closedSlots.includes(slot)) || ''
      );
      setLoadStatus('ready');
    } catch {
      if (request === latestRequestRef.current) setLoadStatus('error');
    }
  }, [selectedDate]);

  useEffect(() => {
    if (isOpen) loadPodData();
  }, [isOpen, loadPodData]);

  if (!isOpen) return null;

  const filteredPods = pods.filter((pod) => {
    if (buildingFilter === 'All') return true;
    if (buildingFilter === 'Boola Katitjin') return pod.building.includes('Boola Katitjin');
    if (buildingFilter === 'Library') return pod.building.includes('Library');
    return true;
  });

  const selectedPod = pods.find((p) => p.podId === selectedPodId);

  const reservationFor = (podId: string, slot: string) =>
    existingReservations.find((r) => r.pod_id === podId && r.time_slot === slot);

  const canBook =
    Boolean(selectedPod && selectedSlot) &&
    !closedSlots.includes(selectedSlot) &&
    !reservationFor(selectedPodId, selectedSlot);

  const handleCancelReservation = async (id: number) => {
    setErrorMessage('');
    setSubmitting(true);
    try {
      await studyPodsApi.cancelReservation(id);
      await loadPodData();
      onBookingCancelled?.(id);
    } catch (error) {
      setErrorMessage(`The booking was not cancelled. ${error instanceof Error ? error.message : 'Please try again.'}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReservation = async () => {
    if (!selectedPod) return;
    setSubmitting(true);
    setErrorMessage('');

    try {
      const res = await studyPodsApi.reservePod({
        podId: selectedPod.podId,
        date: selectedDate,
        timeSlot: selectedSlot,
      });

      setConfirmedBooking({
        bookingRef: res.bookingRef,
        pod: selectedPod,
        date: selectedDate,
        slot: selectedSlot,
      });

      if (res?.reservation && onBookingComplete) {
        onBookingComplete(res.reservation);
      }
      await loadPodData();
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'The pod was not booked. Please try again.');
      await loadPodData();
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = async (bookingRef: string) =>
    setCopiedRef((await copyText(bookingRef)) ? bookingRef : COPY_FAILED);

  const mine = reservationFor(selectedPodId, selectedSlot);

  return (
    <Dialog
      title={confirmedBooking ? `${confirmedBooking.pod.podName} is booked` : 'Book a study pod'}
      intro={
        confirmedBooking
          ? `${confirmedBooking.pod.building}, ${confirmedBooking.pod.level}`
          : 'Each booking earns 15 points. Points are returned if you cancel.'
      }
      onClose={onClose}
      size="max-w-2xl"
    >
      {confirmedBooking ? (
        <div className="space-y-5 text-base">
          <p>
            {formatDay(confirmedBooking.date)}, {confirmedBooking.slot}, for up to {confirmedBooking.pod.capacity} people. 15
            points were added.
          </p>
          <p className="flex flex-wrap items-center gap-4">
            <span>
              Booking code <strong>{confirmedBooking.bookingRef}</strong>
            </span>
            <button type="button" onClick={() => handleCopyRef(confirmedBooking.bookingRef)} className={textButton}>
              {copiedRef === confirmedBooking.bookingRef ? 'Copied' : 'Copy'}
            </button>
            {copiedRef === COPY_FAILED && <span role="alert" className="text-sm">{COPY_FAILED}</span>}
          </p>
          <div className="flex flex-wrap gap-3">
            <button type="button" onClick={onClose} className={primaryButton}>
              Done
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmedBooking(null);
                loadPodData();
              }}
              className={secondaryButton}
            >
              Book another pod
            </button>
          </div>
        </div>
      ) : loadStatus === 'error' ? (
        <LoadError onRetry={loadPodData}>Study pods could not be loaded.</LoadError>
      ) : (
        <div className="space-y-5">
          <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <SelectField id="pod-date" label="Date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)}>
              {upcomingDates().map((d) => (
                <option key={d.value} value={d.value}>
                  {d.label}
                </option>
              ))}
            </SelectField>
            <SelectField id="pod-time" label="Time" value={selectedSlot} onChange={(e) => setSelectedSlot(e.target.value)}>
              {!selectedSlot && <option value="">No times left today</option>}
              {timeSlots.map((slot) => (
                <option key={slot} value={slot} disabled={closedSlots.includes(slot)}>
                  {slot}
                  {closedSlots.includes(slot) ? ' (passed)' : ''}
                </option>
              ))}
            </SelectField>
            <SelectField
              id="pod-building"
              label="Building"
              value={buildingFilter}
              onChange={(e) => {
                const building = e.target.value as typeof buildingFilter;
                setBuildingFilter(building);
                if (building !== 'All' && !selectedPod?.building.includes(building)) {
                  setSelectedPodId(pods.find((pod) => pod.building.includes(building))?.podId ?? '');
                }
              }}
            >
              <option value="All">Any building</option>
              <option value="Boola Katitjin">Boola Katitjin</option>
              <option value="Library">Library</option>
            </SelectField>
          </div>

          {loadStatus === 'loading' ? (
            <p className="text-base">Loading study pods...</p>
          ) : (
            <fieldset>
              <legend className="mb-1.5 text-base font-semibold">Study pod</legend>
              <div className={`max-h-72 overflow-y-auto rounded-md border border-neutral-300 dark:border-neutral-700 ${divided}`}>
                {filteredPods.map((pod) => {
                  const reservation = reservationFor(pod.podId, selectedSlot);
                  return (
                    <label
                      key={pod.podId}
                      className="px-4 py-3 flex items-start gap-3 cursor-pointer has-checked:bg-neutral-100 dark:has-checked:bg-neutral-800"
                    >
                      <input
                        type="radio"
                        name="study-pod"
                        value={pod.podId}
                        checked={selectedPodId === pod.podId}
                        onChange={() => setSelectedPodId(pod.podId)}
                        className="mt-1.5 accent-[#E12744]"
                      />
                      <span className="flex-1 min-w-0 text-base font-semibold">
                        {pod.podName}
                        <span className={`block text-sm font-normal ${muted}`}>
                          {pod.building}, {pod.level}. Seats {pod.capacity}. {pod.facilities.slice(0, 2).join(', ')}
                        </span>
                      </span>
                      <span className={`text-sm ${reservation || !selectedSlot ? muted : 'font-semibold'}`}>
                        {reservation?.is_mine ? 'Yours' : reservation ? 'Taken' : selectedSlot ? 'Free' : 'Closed'}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}

          <div className="flex flex-wrap justify-end gap-3">
            {mine?.is_mine && (
              <button type="button" disabled={submitting} onClick={() => handleCancelReservation(mine.id)} className={secondaryButton}>
                Cancel my booking
              </button>
            )}
            <button type="button" onClick={handleConfirmReservation} disabled={submitting || !canBook} className={primaryButton}>
              {submitting ? 'Booking...' : 'Book this pod'}
            </button>
          </div>
        </div>
      )}
    </Dialog>
  );
}
