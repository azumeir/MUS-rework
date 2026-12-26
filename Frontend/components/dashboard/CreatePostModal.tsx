'use client';

import React, { useRef, useState, useEffect } from 'react';
import Dialog from '@/components/Dialog';
import { FormField, muted, Notice, primaryButton, secondaryButton, SelectField, TextAreaField, textButton } from '@/components/ui';
import { shrinkImage } from '@/lib/image';

const CATEGORIES = ['General', 'Academic', 'Events & Social', 'Clubs & Guild', 'Tech & Coding', 'Creative & Arts', 'Lost & Found'];

interface CreatePostModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  category: string;
  tags: string;
  description: string;
  imageUrl?: string;
  submitting: boolean;
  feedback: string;
  onTitleChange: (value: string) => void;
  onCategoryChange: (value: string) => void;
  onTagsChange: (value: string) => void;
  onDescriptionChange: (value: string) => void;
  onImageUrlChange?: (value: string) => void;
  onSubmit: (e: React.FormEvent) => void;
}

export default function CreatePostModal({
  isOpen,
  onClose,
  title,
  category,
  tags,
  description,
  imageUrl = '',
  submitting,
  feedback,
  onTitleChange,
  onCategoryChange,
  onTagsChange,
  onDescriptionChange,
  onImageUrlChange,
  onSubmit,
}: CreatePostModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [preparing, setPreparing] = useState(false);
  const [imageError, setImageError] = useState('');
  const [fileName, setFileName] = useState('');

  useEffect(() => {
    if (!isOpen) {
      setImageError('');
      setFileName('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;

    setImageError('');
    setPreparing(true);
    try {
      const image = await shrinkImage(file);
      setFileName(file.name);
      onImageUrlChange?.(image);
    } catch {
      setImageError('That picture could not be used. Try a different PNG, JPG or WebP file.');
    } finally {
      input.value = '';
      setPreparing(false);
    }
  };

  const handleRemoveImage = () => {
    if (onImageUrlChange) onImageUrlChange('');
    setFileName('');
  };

  return (
    <Dialog title="Write a post" onClose={onClose}>
      <form onSubmit={onSubmit} className="space-y-5">
        <Notice notice={feedback ? { type: 'error', text: feedback } : null} />
        <FormField
          id="post-title"
          label="Title"
          maxLength={160}
          required
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          hint={category === 'Lost & Found' ? 'Say if it is lost or found, what it is and where' : undefined}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
          <SelectField id="post-category" label="Topic" value={category} onChange={(e) => onCategoryChange(e.target.value)}>
            {CATEGORIES.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </SelectField>
          <FormField id="post-tags" label="Tags, optional" value={tags} onChange={(e) => onTagsChange(e.target.value)} hint="Separate with commas" />
        </div>
        <TextAreaField id="post-text" label="Post" maxLength={5000} rows={5} required value={description} onChange={(e) => onDescriptionChange(e.target.value)} />

        <div>
          <p className="mb-1.5 text-base font-semibold">Picture, optional</p>
          <input type="file" ref={fileInputRef} aria-label="Choose a picture" accept="image/*" onChange={handleFileChange} className="hidden" />
          {imageError && (
            <p role="alert" className="mb-2 text-sm font-semibold text-rose-700 dark:text-rose-300">
              {imageError}
            </p>
          )}
          {preparing ? (
            <p role="status" className="text-base">
              Preparing picture...
            </p>
          ) : imageUrl ? (
            <div className="flex items-center gap-4">
              <img src={imageUrl} alt="" className="w-16 h-16 rounded-sm object-cover" />
              <p className="min-w-0 text-base truncate">{fileName || 'Picture added'}</p>
              <button type="button" onClick={handleRemoveImage} className={textButton}>
                Remove
              </button>
            </div>
          ) : (
            <button type="button" onClick={() => fileInputRef.current?.click()} className={secondaryButton}>
              Choose a picture
            </button>
          )}
        </div>

        <p className={`text-sm ${muted}`}>Posts are checked first. A post that looks abusive waits for staff to review it.</p>
        <div className="flex justify-end gap-3">
          <button type="button" onClick={onClose} className={secondaryButton}>
            Cancel
          </button>
          <button type="submit" disabled={submitting || preparing} className={primaryButton}>
            {submitting ? 'Publishing...' : 'Publish'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
