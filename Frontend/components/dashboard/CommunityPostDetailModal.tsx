'use client';

import React from 'react';
import Link from 'next/link';
import Dialog from '@/components/Dialog';
import { muted, secondaryButton, textButton } from '@/components/ui';
import { CommunityPost } from '@/lib/types';
import { formatPostDate } from '@/lib/dateUtils';
import PostCommentsThread from './PostCommentsThread';

interface CommunityPostDetailModalProps {
  post: CommunityPost | null;
  isOpen: boolean;
  onClose: () => void;
  onUpvote?: (postId: number) => void;
  currentUserId?: string | number;
}

export default function CommunityPostDetailModal({
  post,
  isOpen,
  onClose,
  onUpvote,
  currentUserId,
}: CommunityPostDetailModalProps) {
  if (!isOpen || !post) return null;

  const isAuthor = Boolean(
    currentUserId && post.author_id && Number(currentUserId) === Number(post.author_id)
  );

  return (
    <Dialog
      title={post.title}
      intro={`${isAuthor ? 'You' : post.author_name || 'Student'}, ${formatPostDate(post.created_at)}, in ${post.category || 'General'}`}
      onClose={onClose}
      size="max-w-2xl"
    >
      <div className="space-y-5">
        {post.image_url && <img src={post.image_url} alt="" className="max-h-96 w-auto max-w-full rounded-sm" />}
        <p className="text-base whitespace-pre-wrap break-words">{post.description}</p>
        {post.tags && post.tags.length > 0 && <p className={`text-sm ${muted}`}>Tagged {post.tags.join(', ')}</p>}
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" aria-pressed={Boolean(post.has_upvoted)} onClick={(e) => e.detail < 2 && onUpvote?.(post.id)} className={secondaryButton}>
            {post.has_upvoted ? 'Upvoted' : 'Upvote'} ({post.upvotes ?? post.likes_count ?? 0})
          </button>
          <Link href={`/community#post-${post.id}`} onClick={onClose} className={textButton}>
            Open in Community
          </Link>
        </div>
        <PostCommentsThread postId={post.id} />
      </div>
    </Dialog>
  );
}
