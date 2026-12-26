'use client';

import React, { useRef } from 'react';
import { FEEDBACK_TOPICS } from '@/lib/feedback';
import { Star } from '@/components/icons';
import { field, FormField, muted, Notice, primaryButton, secondaryButton, textButton } from '@/components/ui';

const RATINGS = ['Very poor', 'Poor', 'Fair', 'Good', 'Excellent'];
const labelClass = 'block mb-2 text-base font-semibold';

interface FeedbackFormProps {
  category: string;
  rating: number;
  hoverRating: number;
  comments: string;
  facilityLocation: string;
  isAnonymous: boolean;
  attachment: File | null;
  attachmentPreview: string | null;
  submitting: boolean;
  statusMessage: { type: 'success' | 'error'; text: string } | null;
  onCategoryChange: (cat: string) => void;
  onRatingChange: (rating: number) => void;
  onHoverRatingChange: (rating: number) => void;
  onCommentsChange: (comments: string) => void;
  onFacilityLocationChange: (loc: string) => void;
  onAnonymousChange: (anon: boolean) => void;
  onFileChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: () => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function FeedbackForm({
  category,
  rating,
  hoverRating,
  comments,
  facilityLocation,
  isAnonymous,
  attachment,
  attachmentPreview,
  submitting,
  statusMessage,
  onCategoryChange,
  onRatingChange,
  onHoverRatingChange,
  onCommentsChange,
  onFacilityLocationChange,
  onAnonymousChange,
  onFileChange,
  onRemoveAttachment,
  onSubmit,
}: FeedbackFormProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  return (
    <form onSubmit={onSubmit} className="max-w-2xl space-y-6">
      <Notice notice={statusMessage} />

      <div>
        <label htmlFor="feedback-topic" className={labelClass}>
          What is it about?
        </label>
        <select id="feedback-topic" value={category} onChange={(e) => onCategoryChange(e.target.value)} className={`w-full ${field}`}>
          {Object.entries(FEEDBACK_TOPICS).map(([value, label]) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {category.toLowerCase().includes('facilities') && (
        <FormField
          id="feedback-location"
          label="Where is it?"
          required
          value={facilityLocation}
          onChange={(e) => onFacilityLocationChange(e.target.value)}
          hint="Building and room, for example Boola Katitjin, Room 3.01"
        />
      )}

      <fieldset>
        <legend className={labelClass}>How would you rate it? Optional</legend>
        <div className="flex items-center gap-1" onMouseLeave={() => onHoverRatingChange(0)}>
          {RATINGS.map((label, index) => {
            const value = index + 1;
            return (
              <button
                key={label}
                type="button"
                aria-label={`${value} out of 5, ${label}`}
                aria-pressed={rating === value}
                onMouseEnter={() => onHoverRatingChange(value)}
                onClick={() => onRatingChange(rating === value ? 0 : value)}
                className="p-1 cursor-pointer"
              >
                <Star
                  size={26}
                  className={(hoverRating || rating) >= value ? 'text-[#E12744]' : 'text-neutral-300 dark:text-neutral-600'}
                />
              </button>
            );
          })}
          <span className="ml-3 text-base">{RATINGS[(hoverRating || rating) - 1]}</span>
        </div>
      </fieldset>

      <div>
        <label htmlFor="feedback-comments" className={labelClass}>
          Your comments
        </label>
        <textarea
          id="feedback-comments"
          rows={6}
          maxLength={5000}
          required
          value={comments}
          onChange={(e) => onCommentsChange(e.target.value)}
          className={`w-full ${field}`}
        />
      </div>

      <div>
        <p className={labelClass}>Photo or PDF, optional</p>
        {attachment ? (
          <div className="flex items-center gap-4">
            {attachmentPreview && <img src={attachmentPreview} alt="" className="w-16 h-16 object-cover rounded-sm" />}
            <p className="min-w-0 text-base truncate">{attachment.name}</p>
            <button type="button" onClick={onRemoveAttachment} className={textButton}>
              Remove
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={() => fileInputRef.current?.click()} className={secondaryButton}>
              Choose a file
            </button>
            <span className={`text-sm ${muted}`}>PNG, JPG or PDF, up to 10 MB</span>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          aria-label="Attach a photo or PDF"
          accept="image/png,image/jpeg,image/webp,application/pdf"
          onChange={(e) => {
            onFileChange(e);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      <label className="flex items-start gap-3 cursor-pointer">
        <input
          type="checkbox"
          checked={isAnonymous}
          onChange={(e) => onAnonymousChange(e.target.checked)}
          className="mt-1 w-4 h-4 accent-[#E12744]"
        />
        <span className="text-base">
          Send without my name
          <span className={`block text-sm ${muted}`}>Staff cannot reply, and it will not appear in your history.</span>
        </span>
      </label>

      <button type="submit" disabled={submitting} className={primaryButton}>
        {submitting ? 'Sending...' : 'Send feedback'}
      </button>
    </form>
  );
}
