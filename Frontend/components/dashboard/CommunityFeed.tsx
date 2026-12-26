'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowUp } from '@/components/icons';
import { CommunityPost } from '@/lib/types';
import { formatPostDate } from '@/lib/dateUtils';
import { useAuth } from '@/context/AuthContext';
import CommunityPostDetailModal from './CommunityPostDetailModal';

interface CommunityFeedProps {
  posts: CommunityPost[];
  onCreatePostClick: () => void;
  onUpvotePost?: (postId: number) => void;
}

export default function CommunityFeed({ posts, onCreatePostClick, onUpvotePost }: CommunityFeedProps) {
  const { user } = useAuth();
  const [selectedPostId, setSelectedPostId] = useState<number | null>(null);

  const selectedPost = selectedPostId !== null ? posts.find((p) => p.id === selectedPostId) ?? null : null;

  // Sort by upvotes descending and show only top 3
  const topPosts = [...posts]
    .sort((a, b) => (Number(b.upvotes ?? b.likes_count ?? 0)) - (Number(a.upvotes ?? a.likes_count ?? 0)))
    .slice(0, 3);

  return (
    <>
      <section aria-labelledby="community-heading">
        <div className="flex items-baseline justify-between gap-4 mb-2">
          <h2 id="community-heading" className="text-xl font-bold">
            Popular posts
          </h2>
          <div className="flex gap-5 text-sm font-semibold shrink-0">
            <button type="button" onClick={onCreatePostClick} className="underline underline-offset-4 hover:text-[#E12744] cursor-pointer">
              Write a post
            </button>
            <Link href="/community" className="underline underline-offset-4 hover:text-[#E12744]">
              All posts
            </Link>
          </div>
        </div>

        {topPosts.length === 0 ? (
          <p className="text-base text-neutral-600 dark:text-neutral-300">No posts yet. Write the first one.</p>
        ) : (
          <ul className="divide-y divide-neutral-200 dark:divide-neutral-800">
            {topPosts.map((post) => {
              const upvotes = post.upvotes ?? post.likes_count ?? 0;
              const isAuthor = Boolean(user && post.author_id && Number(user.id) === Number(post.author_id));
              return (
                <li key={post.id} className="py-5 flex gap-5">
                  <button
                    type="button"
                    onClick={(e) => e.detail < 2 && onUpvotePost?.(post.id)}
                    aria-pressed={Boolean(post.has_upvoted)}
                    aria-label={`Upvote ${post.title}, ${upvotes} so far`}
                    className={`shrink-0 self-start w-12 py-2 rounded-md border text-sm font-semibold flex flex-col items-center cursor-pointer ${
                      post.has_upvoted
                        ? 'border-[#E12744] text-[#C01F39] dark:text-rose-300'
                        : 'border-neutral-300 dark:border-neutral-600 hover:border-neutral-900 dark:hover:border-white'
                    }`}
                  >
                    <ArrowUp size={16} />
                    {upvotes}
                  </button>
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => setSelectedPostId(post.id)}
                      className="text-left text-base font-semibold hover:underline underline-offset-4 cursor-pointer break-words"
                    >
                      {post.title}
                    </button>
                    <p className="text-sm text-neutral-600 dark:text-neutral-300">
                      {isAuthor ? 'You' : post.author_name || 'Student'}, {formatPostDate(post.created_at)}, in {post.category}
                    </p>
                    <p className="mt-2 text-base text-neutral-700 dark:text-neutral-200 line-clamp-2">{post.description}</p>
                    {post.image_url && (
                      <img src={post.image_url} alt="" loading="lazy" className="mt-3 max-h-48 rounded-md" />
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Community Post Full Details Modal */}
      <CommunityPostDetailModal
        post={selectedPost}
        isOpen={selectedPost !== null}
        onClose={() => setSelectedPostId(null)}
        onUpvote={onUpvotePost}
        currentUserId={user?.id}
      />
    </>
  );
}
