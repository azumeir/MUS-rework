'use client';

import React, { useState } from 'react';
import Dialog from '@/components/Dialog';
import { FormField, Notice, primaryButton, secondaryButton, textButton } from '@/components/ui';
import { pollsApi } from '@/lib/api';

const MAX_OPTIONS = 6;

interface CreatePollDialogProps {
  onClose: () => void;
  onCreated: (title: string) => void;
}

export default function CreatePollDialog({ onClose, onCreated }: CreatePollDialogProps) {
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = title.trim();
    const answers = options.map((option) => option.trim()).filter(Boolean);
    if (!question || answers.length < 2) {
      setError('Add a question and at least two answers.');
      return;
    }
    if (new Set(answers.map((answer) => answer.toLowerCase())).size < answers.length) {
      setError('Two answers are the same. Change one of them.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      await pollsApi.createPoll({ title: question, description: description.trim(), options: answers });
      onCreated(question);
    } catch (err) {
      setError(`The poll was not published. ${err instanceof Error ? err.message : 'Please try again.'}`);
      setSaving(false);
    }
  };

  return (
    <Dialog title="New poll" onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-5">
        <Notice notice={error ? { type: 'error', text: error } : null} />
        <FormField id="poll-question" label="Question" required maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} />
        <FormField id="poll-details" label="Details, optional" maxLength={1000} value={description} onChange={(e) => setDescription(e.target.value)} />
        <fieldset className="space-y-3">
          <legend className="mb-1.5 text-base font-semibold">Answers</legend>
          {options.map((option, index) => (
            <div key={index} className="flex items-end gap-3">
              <FormField
                id={`poll-answer-${index + 1}`}
                label={`Answer ${index + 1}`}
                required
                value={option}
                onChange={(e) => setOptions(options.map((current, i) => (i === index ? e.target.value : current)))}
                className="flex-1 min-w-0"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  aria-label={`Remove answer ${index + 1}`}
                  onClick={() => setOptions(options.filter((_, i) => i !== index))}
                  className={`pb-3 ${textButton}`}
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {options.length < MAX_OPTIONS && (
            <button type="button" onClick={() => setOptions([...options, ''])} className={textButton}>
              Add an answer
            </button>
          )}
        </fieldset>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" disabled={saving} className={primaryButton}>
            {saving ? 'Publishing...' : 'Publish poll'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
