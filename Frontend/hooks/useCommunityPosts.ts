'use client';

import { useEffect, useState } from 'react';
import type { Dispatch, FormEvent, SetStateAction } from 'react';
import { dashboardApi } from '@/lib/api';
import { CommunityPost } from '@/lib/types';

const DRAFT_KEY = 'mus_community_draft';
const EMPTY_DRAFT = { title: '', description: '', category: 'General', tags: '', imageUrl: '' };

export const errorText = (error: unknown) => (error instanceof Error ? error.message : 'Please try again.');

export function useUpvote(
  posts: CommunityPost[],
  setPosts: Dispatch<SetStateAction<CommunityPost[]>>,
  onError: (message: string) => void
) {
  return async (postId: number) => {
    const current = posts.find((p) => p.id === postId);
    if (!current) return;
    const patch = (changes: Partial<CommunityPost>) =>
      setPosts((prev) => prev.map((p) => (p.id === postId ? { ...p, ...changes } : p)));

    const upvoted = !current.has_upvoted;
    const count = Number(current.upvotes ?? 0);
    patch({ has_upvoted: upvoted, upvotes: Math.max(0, count + (upvoted ? 1 : -1)) });
    try {
      const result = await dashboardApi.setUpvote(postId, upvoted);
      patch({ has_upvoted: result.has_upvoted, upvotes: Number(result.upvotes) });
    } catch (error) {
      patch({ has_upvoted: current.has_upvoted, upvotes: count });
      onError(`Your upvote was not saved. ${errorText(error)}`);
    }
  };
}

export function usePostComposer(onCreated: (post: CommunityPost, message: string) => void) {
  const [isOpen, setIsOpen] = useState(false);
  const [draft, setDraft] = useState(EMPTY_DRAFT);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) setDraft({ ...EMPTY_DRAFT, ...JSON.parse(saved) });
    } catch (error) {
      console.warn('Could not restore the post draft:', error);
    } finally {
      setDraftLoaded(true);
    }
  }, []);

  useEffect(() => {
    if (!draftLoaded) return;
    try {
      if (draft.title || draft.description || draft.tags || draft.imageUrl) {
        localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
      } else {
        localStorage.removeItem(DRAFT_KEY);
      }
    } catch (error) {
      console.warn('Could not save the post draft:', error);
    }
  }, [draft, draftLoaded]);

  const update = (field: keyof typeof EMPTY_DRAFT) => (value: string) =>
    setDraft((prev) => ({ ...prev, [field]: value }));

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft.title.trim() || !draft.description.trim()) {
      setFeedback('Please give your post a title and a description.');
      return;
    }
    setSubmitting(true);
    setFeedback('');
    try {
      const { message, post } = await dashboardApi.createPost({
        title: draft.title.trim(),
        description: draft.description.trim(),
        category: draft.category,
        tags: draft.tags.split(',').map((t) => t.trim()).filter(Boolean),
        image_url: draft.imageUrl.trim() || undefined,
      });
      onCreated(post, message);
      setDraft(EMPTY_DRAFT);
      setIsOpen(false);
    } catch (error) {
      setFeedback(`Your post was not published. ${errorText(error)}`);
    } finally {
      setSubmitting(false);
    }
  };

  return {
    open: () => setIsOpen(true),
    modalProps: {
      isOpen,
      onClose: () => setIsOpen(false),
      title: draft.title,
      category: draft.category,
      tags: draft.tags,
      description: draft.description,
      imageUrl: draft.imageUrl,
      submitting,
      feedback,
      onTitleChange: update('title'),
      onCategoryChange: update('category'),
      onTagsChange: update('tags'),
      onDescriptionChange: update('description'),
      onImageUrlChange: update('imageUrl'),
      onSubmit,
    },
  };
}
