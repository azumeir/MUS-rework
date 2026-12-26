'use client';

import React, { useState, useEffect } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { useAuth } from '@/context/AuthContext';
import { dashboardApi, adminApi } from '@/lib/api';
import { formatPostDate } from '@/lib/dateUtils';
import { CommunityPost } from '@/lib/types';
import { divided, LoadError, muted, Notice, NoticeMessage, page, PageHeader, Tabs, textButton } from '@/components/ui';

const TABS = [
  { id: 'flagged', label: 'Needs review' },
  { id: 'publish', label: 'Published' },
  { id: 'rejected', label: 'Hidden' },
  { id: 'all', label: 'All posts' },
] as const;

type PostStatus = 'publish' | 'flagged' | 'rejected';

const STATUS_LABELS: Record<PostStatus, string> = {
  publish: 'published',
  flagged: 'waiting for review',
  rejected: 'hidden',
};

const POST_ACTIONS: { status: PostStatus; label: string }[] = [
  { status: 'publish', label: 'Publish' },
  { status: 'flagged', label: 'Hold for review' },
  { status: 'rejected', label: 'Hide' },
];

export default function ModerationPage() {
  const { role } = useAuth();
  const canDelete = /admin/i.test(role || '');
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [filter, setFilter] = useState<(typeof TABS)[number]['id']>('flagged');
  const [actionNotice, setActionNotice] = useState<NoticeMessage | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  useEffect(() => {
    loadModerationQueue();
  }, []);

  const loadModerationQueue = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const res = await dashboardApi.getPosts({ sort: 'recent' });
      setPosts(res.posts);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleAction = async (post: CommunityPost, action: PostStatus | 'delete') => {
    if (action === 'delete' && !confirm('Delete this post and its comments for good?')) return;
    try {
      if (action === 'delete') {
        await dashboardApi.deletePost(post.id);
        setPosts((prev) => prev.filter((p) => p.id !== post.id));
        setActionNotice({ type: 'success', text: `"${post.title}" was deleted.` });
      } else {
        await adminApi.updatePostStatus(post.id, action);
        setPosts((prev) => prev.map((p) => (p.id === post.id ? { ...p, moderation_status: action } : p)));
        setActionNotice({ type: 'success', text: `"${post.title}" is now ${STATUS_LABELS[action]}.` });
      }
    } catch (error) {
      setActionNotice({ type: 'error', text: `"${post.title}" was not changed. ${error instanceof Error ? error.message : 'Please try again.'}` });
    }
  };

  const filteredPosts = posts.filter((p) => {
    if (filter === 'all') return true;
    return p.moderation_status === filter;
  });

  return (
    <RoleGuard allowedRoles={['Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Moderation" intro="Posts that look abusive wait here until you decide." />

        <div className="mt-6 empty:hidden">
          <Notice notice={actionNotice} onDismiss={() => setActionNotice(null)} />
        </div>

        <div className="mt-6">
          <Tabs tabs={TABS} active={filter} onChange={setFilter} />
        </div>

        {loadError ? (
          <div className="mt-6">
            <LoadError onRetry={loadModerationQueue}>Posts could not be loaded. {loadError}</LoadError>
          </div>
        ) : filteredPosts.length === 0 ? (
          <p className="py-6 text-base">
            {loading ? 'Loading posts...' : filter === 'flagged' ? 'Nothing is waiting for review.' : 'No posts here.'}
          </p>
        ) : (
          <ul className={divided}>
            {filteredPosts.map((post) => {
              const score = Number(post.moderation_score);
              const percent = Math.round((score > 1 ? score / 100 : score) * 100);
              return (
                <li key={post.id} className="py-5">
                  <h2 className="text-lg font-semibold break-words">{post.title}</h2>
                  <p className={`text-sm ${muted}`}>
                    {post.author_name}, {formatPostDate(post.created_at)}, in {post.category},{' '}
                    {STATUS_LABELS[post.moderation_status as PostStatus] || post.moderation_status}
                    {percent >= 50 && `, ${percent}% likely to be abusive`}
                  </p>
                  <p className="mt-2 max-w-3xl text-base whitespace-pre-wrap break-words">{post.description}</p>
                  <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                    {POST_ACTIONS.filter(({ status }) => status !== post.moderation_status).map(({ status, label }) => (
                      <button key={status} type="button" onClick={() => handleAction(post, status)} className={textButton}>
                        {label}
                      </button>
                    ))}
                    {canDelete && (
                      <button type="button" onClick={() => handleAction(post, 'delete')} className={textButton}>
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

      </div>
    </RoleGuard>
  );
}
