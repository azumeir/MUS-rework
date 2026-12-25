'use client';

import React, { useState } from 'react';

interface InterestsEditorProps {
  interests: string[];
  onSave: (interests: string[]) => Promise<void>;
}

const SUGGESTIONS = [
  'Artificial Intelligence',
  'Cybersecurity',
  'Esports & Gaming',
  'Robotics',
  'Design & Creative',
  'Business & Startups',
  'Campus Guild',
  'Music & Arts',
];

export default function InterestsEditor({ interests, onSave }: InterestsEditorProps) {
  const [draft, setDraft] = useState<string[] | null>(null);
  const [custom, setCustom] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const close = () => {
    setDraft(null);
    setCustom('');
    setError('');
  };

  const handleSave = async () => {
    const typed = custom.split(',').map((item) => item.trim()).filter(Boolean);
    setSaving(true);
    setError('');
    try {
      await onSave(Array.from(new Set([...(draft ?? []), ...typed])));
      close();
    } catch (err) {
      setError(`Your interests were not saved. ${err instanceof Error ? err.message : 'Please try again.'}`);
    } finally {
      setSaving(false);
    }
  };

  if (!draft) {
    return (
      <p className="text-base text-neutral-600 dark:text-neutral-300">
        {interests.length > 0
          ? `Events, polls and posts about ${interests.join(', ')} are shown first. `
          : 'Pick a few interests and matching events, polls and posts are shown first. '}
        <button
          type="button"
          onClick={() => setDraft(interests)}
          className="font-semibold text-neutral-900 dark:text-white underline underline-offset-4 cursor-pointer"
        >
          {interests.length > 0 ? 'Change interests' : 'Choose interests'}
        </button>
      </p>
    );
  }

  const options = Array.from(new Set([...SUGGESTIONS, ...interests]));

  return (
    <section aria-labelledby="interests-heading">
      <h2 id="interests-heading" className="text-xl font-bold mb-3">
        Your interests
      </h2>
      <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
        {options.map((option) => (
          <label key={option} className="flex items-center gap-3 text-base cursor-pointer">
            <input
              type="checkbox"
              checked={draft.includes(option)}
              onChange={() =>
                setDraft(draft.includes(option) ? draft.filter((item) => item !== option) : [...draft, option])
              }
              className="size-4 accent-[#E12744]"
            />
            {option}
          </label>
        ))}
      </div>
      <label className="block mt-4 text-sm font-semibold">
        Anything else, separated by commas
        <input
          type="text"
          value={custom}
          onChange={(e) => setCustom(e.target.value)}
          className="mt-1 block w-full px-3 py-2 rounded-md border border-neutral-400 dark:border-neutral-600 bg-white dark:bg-neutral-900 text-base font-normal"
        />
      </label>
      {error && (
        <p role="alert" className="mt-3 text-sm font-semibold text-rose-700 dark:text-rose-300">
          {error}
        </p>
      )}
      <div className="mt-4 flex items-center gap-5">
        <button
          type="button"
          onClick={handleSave}
          disabled={saving}
          className="px-4 py-2 rounded-md bg-[#E12744] hover:bg-[#8B2140] text-white text-sm font-semibold disabled:opacity-60 cursor-pointer"
        >
          {saving ? 'Saving...' : 'Save interests'}
        </button>
        <button type="button" onClick={close} className="text-sm font-semibold underline underline-offset-4 cursor-pointer">
          Cancel
        </button>
      </div>
    </section>
  );
}
