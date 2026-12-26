'use client';

import { useCallback, useState } from 'react';
import type { FormEvent } from 'react';

export function useFormSubmit() {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event: FormEvent, action: () => Promise<void>) => {
    event.preventDefault();
    if (saving) return;
    setSaving(true);
    setError('');
    try {
      await action();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const clearError = useCallback(() => setError(''), []);

  return { saving, error, submit, clearError };
}
