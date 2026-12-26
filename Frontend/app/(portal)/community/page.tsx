'use client';

import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import Dialog from '@/components/Dialog';
import { ArrowUp } from '@/components/icons';
import {
  field,
  LoadError,
  muted,
  Notice,
  NoticeMessage,
  page,
  PageHeader,
  primaryButton,
  secondaryButton,
  textButton,
} from '@/components/ui';
import RoleGuard from '@/components/RoleGuard';
import { useAuth } from '@/context/AuthContext';
import { copyText } from '@/lib/clipboard';
import { dashboardApi } from '@/lib/api';
import { CommunityPost } from '@/lib/types';
import { formatPostDate } from '@/lib/dateUtils';
import { errorText, usePostComposer, useUpvote } from '@/hooks/useCommunityPosts';
import CreatePostModal from '@/components/dashboard/CreatePostModal';
import PostCommentsThread from '@/components/dashboard/PostCommentsThread';

const CATEGORIES = [
  'All',
  'Academic',
  'General',
  'Clubs & Guild',
  'Tech & Coding',
  'Creative & Arts',
  'Events & Social',
  'Lost & Found',
];

export default function CommunityHighlightsPage() {
  const { user } = useAuth();

  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [sortBy, setSortBy] = useState<'top' | 'recent'>('top');
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [expandedCommentsPostId, setExpandedCommentsPostId] = useState<number | null>(null);

  // Delete post modal state
  const [postToDelete, setPostToDelete] = useState<CommunityPost | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  // Image lightbox preview state
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [highlightedPostId, setHighlightedPostId] = useState<number | null>(null);
  const latestRequestRef = useRef(0);
  const shownLinkRef = useRef('');

  const loadPosts = useCallback(async () => {
    const request = ++latestRequestRef.current;
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await dashboardApi.getPosts({ sort: sortBy, category: selectedCategory });
      if (request === latestRequestRef.current) setPosts(res.posts);
    } catch {
      if (request === latestRequestRef.current) setLoadFailed(true);
    } finally {
      if (request === latestRequestRef.current) setLoading(false);
    }
  }, [sortBy, selectedCategory]);

  useEffect(() => {
    loadPosts();
  }, [loadPosts]);

  const showLinkedPost = useCallback(() => {
    const { hash } = window.location;
    const postId = Number(hash.match(/^#post-(\d+)$/)?.[1]);
    if (!postId || shownLinkRef.current === hash) return;
    const element = document.getElementById(`post-${postId}`);
    if (!element) return;
    shownLinkRef.current = hash;
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setHighlightedPostId(postId);
  }, []);

  useEffect(() => {
    if (!loading) showLinkedPost();
  }, [loading, posts, searchQuery, showLinkedPost]);

  useEffect(() => {
    const handleHashChange = () => {
      shownLinkRef.current = '';
      setHighlightedPostId(null);
      setSearchQuery('');
      setSelectedCategory('All');
      showLinkedPost();
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [showLinkedPost]);

  const handleUpvote = useUpvote(posts, setPosts, (text) => setNotice({ type: 'error', text }));
  const composer = usePostComposer((post, text) => {
    setPosts((prev) => [post, ...prev]);
    setNotice({ type: 'success', text });
  });

  const handleShare = async (post: CommunityPost) => {
    const shareUrl = `${window.location.origin}/community#post-${post.id}`;
    if (await copyText(`${post.title} - ${shareUrl}`)) setCopiedId(post.id);
    else setNotice({ type: 'error', text: `Your browser blocked copying. The link is ${shareUrl}` });
  };

  const handleDeleteClick = (post: CommunityPost) => {
    setPostToDelete(post);
    setDeleteError('');
  };

  const handleConfirmDelete = async () => {
    if (!postToDelete) return;
    try {
      setDeleting(true);
      setDeleteError('');
      await dashboardApi.deletePost(postToDelete.id);
      setPosts((prev) => prev.filter((p) => p.id !== postToDelete.id));
      setPostToDelete(null);
    } catch (error) {
      setDeleteError(errorText(error));
    } finally {
      setDeleting(false);
    }
  };

  // Filter and sort posts in memory
  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      const query = searchQuery.toLowerCase().trim();
      if (!query) return true;
      const titleMatch = (p.title || '').toLowerCase().includes(query);
      const descMatch = (p.description || '').toLowerCase().includes(query);
      const authorMatch = (p.author_name || '').toLowerCase().includes(query);
      const tagMatch = (p.tags || []).some((t) => t.toLowerCase().includes(query));
      return titleMatch || descMatch || authorMatch || tagMatch;
    });
  }, [posts, searchQuery]);

  return (
    <RoleGuard allowedRoles={['Student', 'Staff', 'Admin', 'Master Admin']}>
      <div className={`${page} space-y-6`}>
        <PageHeader title="Community">
          <button type="button" onClick={composer.open} className={primaryButton}>
            Write a post
          </button>
        </PageHeader>

        <Notice notice={notice} onDismiss={() => setNotice(null)} />

        <div className="flex flex-wrap gap-3">
          <input
            type="search"
            aria-label="Search posts"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts, tags or people"
            className={`w-full sm:w-auto sm:flex-1 ${field}`}
          />
          <select
            aria-label="Topic"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className={`flex-1 sm:flex-none ${field}`}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {category === 'All' ? 'All topics' : category}
              </option>
            ))}
          </select>
          <select
            aria-label="Sort posts"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as 'top' | 'recent')}
            className={`flex-1 sm:flex-none ${field}`}
          >
            <option value="top">Most upvoted</option>
            <option value="recent">Newest</option>
          </select>
        </div>

        {loadFailed ? (
          <LoadError onRetry={loadPosts}>Posts could not be loaded.</LoadError>
        ) : loading && posts.length === 0 ? (
          <p className="text-base">Loading posts...</p>
        ) : filteredPosts.length === 0 ? (
          <div className="space-y-3">
            <p className="text-base">
              {searchQuery || selectedCategory !== 'All' ? 'No posts match.' : 'No posts yet. Write the first one.'}
            </p>
            {(searchQuery || selectedCategory !== 'All') && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className={secondaryButton}
              >
                Show all posts
              </button>
            )}
          </div>
        ) : (
          <ul className="max-w-4xl divide-y divide-neutral-200 dark:divide-neutral-800">
            {filteredPosts.map((post) => {
              const isAuthor = Boolean(user && post.author_id && Number(user.id) === Number(post.author_id));
              const upvotes = post.upvotes ?? post.likes_count ?? 0;
              const comments = post.comments_count ?? 0;
              const showsComments = expandedCommentsPostId === post.id;

              return (
                <li
                  id={`post-${post.id}`}
                  key={post.id}
                  className={`py-6 flex gap-5 scroll-mt-20 ${highlightedPostId === post.id ? 'linked-post' : ''}`}
                >
                  <button
                    type="button"
                    onClick={(e) => e.detail < 2 && handleUpvote(post.id)}
                    disabled={Boolean(post.moderation_status && post.moderation_status !== 'publish')}
                    aria-pressed={Boolean(post.has_upvoted)}
                    aria-label={`Upvote ${post.title}, ${upvotes} so far`}
                    className={`shrink-0 self-start w-12 py-2 rounded-md border text-sm font-semibold flex flex-col items-center cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                      post.has_upvoted
                        ? 'border-[#E12744] text-[#C01F39] dark:text-rose-300'
                        : 'border-neutral-300 dark:border-neutral-600 hover:border-neutral-900 dark:hover:border-white'
                    }`}
                  >
                    <ArrowUp size={16} />
                    {upvotes}
                  </button>

                  <article className="min-w-0 flex-1">
                    <h2 className="text-lg font-semibold break-words">{post.title}</h2>
                    <p className={`text-sm ${muted}`}>
                      {isAuthor ? 'You' : post.author_name || 'Student'}, {formatPostDate(post.created_at)}, in {post.category}
                    </p>
                    {post.moderation_status && post.moderation_status !== 'publish' && (
                      <p className="mt-2 text-sm font-semibold text-amber-800 dark:text-amber-200">
                        Waiting for staff review. Only you and staff can see this post.
                      </p>
                    )}
                    <p className="mt-2 text-base text-neutral-700 dark:text-neutral-200 whitespace-pre-line break-words">
                      {post.description}
                    </p>

                    {post.image_url && (
                      <button
                        type="button"
                        onClick={() => setSelectedImage(post.image_url || null)}
                        aria-label={`Open the picture in ${post.title}`}
                        className="mt-3 block cursor-zoom-in"
                      >
                        <img src={post.image_url} alt="" loading="lazy" className="max-h-80 max-w-full rounded-md" />
                      </button>
                    )}

                    {post.tags && post.tags.length > 0 && (
                      <p className={`mt-3 text-sm ${muted}`}>Tagged {post.tags.join(', ')}</p>
                    )}

                    <div className="mt-3 flex flex-wrap gap-5">
                      <button
                        type="button"
                        aria-expanded={showsComments}
                        onClick={() => setExpandedCommentsPostId(showsComments ? null : post.id)}
                        className={textButton}
                      >
                        {showsComments
                          ? 'Hide comments'
                          : comments === 0
                          ? 'Add a comment'
                          : `${comments} ${comments === 1 ? 'comment' : 'comments'}`}
                      </button>
                      <button type="button" onClick={() => handleShare(post)} className={textButton}>
                        {copiedId === post.id ? 'Link copied' : 'Copy link'}
                      </button>
                      {isAuthor && (
                        <button type="button" onClick={() => handleDeleteClick(post)} className={textButton}>
                          Delete
                        </button>
                      )}
                    </div>

                    {showsComments && (
                      <div className="mt-4">
                        <PostCommentsThread
                          postId={post.id}
                          onCommentCountChange={(count) =>
                            setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, comments_count: count } : p)))
                          }
                        />
                      </div>
                    )}
                  </article>
                </li>
              );
            })}
          </ul>
        )}

        <CreatePostModal {...composer.modalProps} />

        {postToDelete && (
          <Dialog
            title="Delete this post?"
            intro={`${postToDelete.title} and its comments will be removed for everyone. This cannot be undone.`}
            onClose={() => setPostToDelete(null)}
            size="max-w-md"
          >
            <Notice notice={deleteError ? { type: 'error', text: deleteError } : null} />
            <div className="mt-4 flex justify-end gap-3">
              <button type="button" onClick={() => setPostToDelete(null)} disabled={deleting} className={secondaryButton}>
                Keep post
              </button>
              <button type="button" onClick={handleConfirmDelete} disabled={deleting} className={primaryButton}>
                {deleting ? 'Deleting...' : 'Delete post'}
              </button>
            </div>
          </Dialog>
        )}

        {selectedImage && (
          <Dialog title="Picture" onClose={() => setSelectedImage(null)} size="max-w-2xl">
            <img src={selectedImage} alt="From the community post" className="max-h-[75vh] max-w-full w-auto mx-auto" />
          </Dialog>
        )}
      </div>
    </RoleGuard>
  );
}
