'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { feedbackApi } from '@/lib/api';
import { FeedbackSubmission } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { FeedbackForm, FeedbackHistoryList } from '@/components/feedback';
import RoleGuard from '@/components/RoleGuard';
import { page, PageHeader } from '@/components/ui';

export default function FeedbackPage() {
  const { isAuthenticated } = useAuth();
  const [category, setCategory] = useState('General Campus Experience');
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [comments, setComments] = useState('');
  const [facilityLocation, setFacilityLocation] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [attachment, setAttachment] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [pastFeedback, setPastFeedback] = useState<FeedbackSubmission[]>([]);
  const [historyStatus, setHistoryStatus] = useState<'loading' | 'ready' | 'error'>('loading');

  const loadSubmissions = useCallback(async () => {
    try {
      const data: FeedbackSubmission[] = await feedbackApi.getAll();
      setPastFeedback(data);
      setHistoryStatus('ready');
    } catch {
      setHistoryStatus('error');
    }
  }, []);

  useEffect(() => {
    if (isAuthenticated) loadSubmissions();
  }, [isAuthenticated, loadSubmissions]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'Attachment must be 10MB or smaller.' });
      return;
    }

    setAttachment(file);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => setAttachmentPreview(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      setAttachmentPreview(null);
    }
  };

  const handleRemoveAttachment = () => {
    setAttachment(null);
    setAttachmentPreview(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!comments.trim()) return;

    setSubmitting(true);
    setStatusMessage(null);

    let base64Attachment = '';
    if (attachment) {
      base64Attachment = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve((reader.result as string) || '');
        reader.readAsDataURL(attachment);
      });
    }

    try {
      await feedbackApi.submit({
        category,
        rating: rating || undefined,
        message: comments.trim(),
        facilityLocation: category.toLowerCase().includes('facilities') ? facilityLocation : undefined,
        isAnonymous,
        attachmentBase64: base64Attachment || undefined,
        attachmentName: attachment ? attachment.name : undefined,
      });

      setStatusMessage({
        type: 'success',
        text: isAnonymous
          ? 'Thank you. Your anonymous feedback was sent. It will not appear in your history because no name is stored with it.'
          : 'Thank you. Your feedback was sent to campus staff.',
      });
      setComments('');
      setRating(0);
      setFacilityLocation('');
      handleRemoveAttachment();
      loadSubmissions();
    } catch (error) {
      setStatusMessage({
        type: 'error',
        text: `Your feedback was not sent. ${error instanceof Error ? error.message : 'Please try again.'}`,
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <RoleGuard allowedRoles={['Student', 'Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Feedback" intro="Tell campus staff what is working, or report something that is broken." />

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-x-16 gap-y-12">
          <FeedbackForm
            category={category}
            rating={rating}
            hoverRating={hoverRating}
            comments={comments}
            facilityLocation={facilityLocation}
            isAnonymous={isAnonymous}
            attachment={attachment}
            attachmentPreview={attachmentPreview}
            submitting={submitting}
            statusMessage={statusMessage}
            onCategoryChange={setCategory}
            onRatingChange={setRating}
            onHoverRatingChange={setHoverRating}
            onCommentsChange={setComments}
            onFacilityLocationChange={setFacilityLocation}
            onAnonymousChange={setIsAnonymous}
            onFileChange={handleFileChange}
            onRemoveAttachment={handleRemoveAttachment}
            onSubmit={handleSubmit}
          />
          <FeedbackHistoryList submissions={pastFeedback} status={historyStatus} />
        </div>
      </div>
    </RoleGuard>
  );
}
