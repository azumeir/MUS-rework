'use client';

import React, { useState } from 'react';
import { formatClock, formatDay } from '@/lib/dateUtils';
import Dialog from '@/components/Dialog';
import { ChevronLeft, ChevronRight, Pencil, Trash2 } from '@/components/icons';
import { FormField, Notice, primaryButton, secondaryButton, SelectField } from '@/components/ui';

export interface CalendarEntry {
  id?: number;
  date: string;
  title: string;
  time?: string;
  end_time?: string;
  room?: string;
  location?: string;
  type?: string;
  category?: string;
  is_personal?: boolean;
  can_edit?: boolean;
}

interface CampusCalendarProps {
  currentMonthDate: Date;
  calendarEntries: CalendarEntry[];
  selectedCalendarDate: string | null;
  onMonthChange: (newDate: Date) => void;
  onSelectDate: (date: string | null) => void;
  onCreateEvent?: (payload: { title: string; date: string; time?: string; category?: string }) => Promise<any>;
  onUpdateEvent?: (id: number, payload: { title?: string; date?: string; time?: string | null; category?: string }) => Promise<any>;
  onDeleteEvent?: (id: number) => Promise<any>;
}

const formatDateIso = (d: Date) => {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const iconButton =
  'p-2 rounded-md text-neutral-600 dark:text-neutral-300 hover:bg-neutral-200 dark:hover:bg-neutral-800 cursor-pointer';

export default function CampusCalendar({
  currentMonthDate,
  calendarEntries,
  selectedCalendarDate,
  onMonthChange,
  onSelectDate,
  onCreateEvent,
  onUpdateEvent,
  onDeleteEvent,
}: CampusCalendarProps) {
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<CalendarEntry | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formDate, setFormDate] = useState('');
  const [formTime, setFormTime] = useState('');
  const [formCategory, setFormCategory] = useState('personal');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [deleteConfirmEvent, setDeleteConfirmEvent] = useState<CalendarEntry | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const totalDays = new Date(year, month + 1, 0).getDate();
  const blanks = Array.from({ length: firstDay });
  const days = Array.from({ length: totalDays }, (_, i) => i + 1);

  const prevMonth = () => {
    onMonthChange(new Date(year, month - 1, 1));
    onSelectDate(null);
  };

  const nextMonth = () => {
    onMonthChange(new Date(year, month + 1, 1));
    onSelectDate(null);
  };

  const selectedDayEvents = selectedCalendarDate
    ? calendarEntries.filter((it) => it.date === selectedCalendarDate)
    : [];

  const handleOpenCreateModal = (presetDate?: string) => {
    setEditingEvent(null);
    setFormTitle('');
    setFormDate(presetDate || selectedCalendarDate || formatDateIso(new Date()));
    setFormTime('');
    setFormCategory('personal');
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const handleOpenEditModal = (event: CalendarEntry) => {
    setEditingEvent(event);
    setFormTitle(event.title);
    setFormDate(event.date);
    setFormTime(event.time || '');
    setFormCategory(event.category || event.type || 'personal');
    setErrorMessage(null);
    setIsModalOpen(true);
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTitle.trim()) {
      setErrorMessage('Please enter an event title.');
      return;
    }
    if (!formDate.trim()) {
      setErrorMessage('Please select a valid date.');
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);

    try {
      if (editingEvent && editingEvent.id && onUpdateEvent) {
        await onUpdateEvent(editingEvent.id, {
          title: formTitle.trim(),
          date: formDate.trim(),
          time: formTime.trim() || null,
          category: formCategory.trim(),
        });
      } else if (onCreateEvent) {
        await onCreateEvent({
          title: formTitle.trim(),
          date: formDate.trim(),
          time: formTime.trim() || undefined,
          category: formCategory.trim(),
        });
      }
      setIsModalOpen(false);
    } catch (err: any) {
      setErrorMessage(err.message || 'Failed to save calendar event.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteConfirmEvent?.id || !onDeleteEvent) return;
    setIsDeleting(true);
    setDeleteError('');
    try {
      await onDeleteEvent(deleteConfirmEvent.id);
      setDeleteConfirmEvent(null);
    } catch (err: any) {
      setDeleteError(`The entry was not deleted. ${err.message || 'Please try again.'}`);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <section aria-labelledby="calendar-heading">
      <div className="flex items-center justify-between gap-2 mb-3">
        <h2 id="calendar-heading" className="text-xl font-bold">
          {currentMonthDate.toLocaleString('en-AU', { month: 'long', year: 'numeric' })}
        </h2>
        <div className="flex items-center">
          <button type="button" onClick={prevMonth} aria-label="Previous month" className={iconButton}>
            <ChevronLeft size={18} />
          </button>
          <button type="button" onClick={nextMonth} aria-label="Next month" className={iconButton}>
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 text-center text-sm text-neutral-600 dark:text-neutral-300">
        {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
        {blanks.map((_, i) => (
          <div key={`blank-${i}`} />
        ))}
        {days.map((d) => {
          const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          const eventCount = calendarEntries.filter((it) => it.date === dateStr).length;
          const isSelected = selectedCalendarDate === dateStr;
          const isToday = dateStr === formatDateIso(new Date());

          return (
            <button
              type="button"
              key={d}
              onClick={() => onSelectDate(isSelected ? null : dateStr)}
              aria-label={`${formatDay(dateStr)}, ${eventCount} ${eventCount === 1 ? 'entry' : 'entries'}`}
              aria-pressed={isSelected}
              aria-current={isToday ? 'date' : undefined}
              className={`relative h-10 rounded-md text-sm cursor-pointer ${
                isSelected
                  ? 'bg-[#E12744] text-white font-bold'
                  : `hover:bg-neutral-200 dark:hover:bg-neutral-800 ${
                      eventCount > 0 ? 'text-neutral-950 dark:text-white font-bold' : 'text-neutral-600 dark:text-neutral-400'
                    } ${isToday ? 'ring-1 ring-inset ring-neutral-500' : ''}`
              }`}
            >
              {d}
              {eventCount > 0 && !isSelected && (
                <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-3 h-0.5 bg-[#E12744]" />
              )}
            </button>
          );
        })}
      </div>

      {selectedCalendarDate && (
        <div className="mt-4">
          <h3 className="text-base font-semibold">
            {formatDay(selectedCalendarDate, { weekday: 'long', day: 'numeric', month: 'long' })}
          </h3>
          {selectedDayEvents.length === 0 ? (
            <p className="mt-1 text-sm text-neutral-600 dark:text-neutral-300">Nothing on this day.</p>
          ) : (
            <ul className="mt-1 divide-y divide-neutral-200 dark:divide-neutral-800">
              {selectedDayEvents.map((item, idx) => (
                <li key={item.id ?? `${item.title}-${idx}`} className="py-2 flex items-start justify-between gap-3">
                  <div className="min-w-0 text-sm">
                    <p className="font-semibold break-words">{item.title}</p>
                    <p className="text-neutral-600 dark:text-neutral-300">
                      {[item.time && formatClock(item.time), item.location].filter(Boolean).join(', ')}
                    </p>
                  </div>
                  {item.is_personal && item.id && (
                    <div className="flex shrink-0">
                      {onUpdateEvent && (
                        <button type="button" onClick={() => handleOpenEditModal(item)} aria-label={`Edit ${item.title}`} className={iconButton}>
                          <Pencil size={16} />
                        </button>
                      )}
                      {onDeleteEvent && (
                        <button type="button" onClick={() => { setDeleteError(''); setDeleteConfirmEvent(item); }} aria-label={`Delete ${item.title}`} className={iconButton}>
                          <Trash2 size={16} />
                        </button>
                      )}
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {onCreateEvent && (
        <button
          type="button"
          onClick={() => handleOpenCreateModal()}
          className="mt-3 text-sm font-semibold underline underline-offset-4 hover:text-[#E12744] cursor-pointer"
        >
          {selectedCalendarDate ? 'Add to this day' : 'Add to my calendar'}
        </button>
      )}

      {isModalOpen && (
        <Dialog
          title={editingEvent ? 'Edit calendar entry' : 'Add to my calendar'}
          onClose={() => setIsModalOpen(false)}
          size="max-w-md"
        >
          <form onSubmit={handleSubmitForm} className="space-y-5">
            <Notice notice={errorMessage ? { type: 'error', text: errorMessage } : null} />
            <FormField id="entry-title" label="Title" required maxLength={160} value={formTitle} onChange={(e) => setFormTitle(e.target.value)} />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
              <FormField id="entry-date" label="Date" type="date" required value={formDate} onChange={(e) => setFormDate(e.target.value)} />
              <FormField id="entry-time" label="Time, optional" type="time" value={formTime} onChange={(e) => setFormTime(e.target.value)} />
            </div>
            <SelectField id="entry-category" label="Type" value={formCategory} onChange={(e) => setFormCategory(e.target.value)}>
              <option value="personal">Personal</option>
              <option value="academic">Unit</option>
              <option value="study">Study group</option>
              <option value="social">Social or club</option>
              <option value="deadline">Assessment due</option>
              <option value="competition">Competition</option>
            </SelectField>
            <div className="flex justify-end gap-3">
              <button type="button" onClick={() => setIsModalOpen(false)} className={secondaryButton}>
                Cancel
              </button>
              <button type="submit" disabled={isSubmitting} className={primaryButton}>
                {isSubmitting ? 'Saving...' : editingEvent ? 'Save changes' : 'Add'}
              </button>
            </div>
          </form>
        </Dialog>
      )}

      {deleteConfirmEvent && (
        <Dialog title="Delete this entry?" onClose={() => setDeleteConfirmEvent(null)} size="max-w-md">
          <Notice notice={deleteError ? { type: 'error', text: deleteError } : null} />
          <p className="text-base">{deleteConfirmEvent.title} will be removed from your calendar.</p>
          <div className="mt-5 flex justify-end gap-3">
            <button type="button" onClick={() => setDeleteConfirmEvent(null)} className={secondaryButton}>
              Keep entry
            </button>
            <button type="button" onClick={handleConfirmDelete} disabled={isDeleting} className={primaryButton}>
              {isDeleting ? 'Deleting...' : 'Delete entry'}
            </button>
          </div>
        </Dialog>
      )}
    </section>
  );
}
