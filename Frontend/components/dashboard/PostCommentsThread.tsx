'use client';

import React, { useState, useEffect, useRef } from 'react';
import { divided, field, muted, Notice, primaryButton, textButton } from '@/components/ui';
import { dashboardApi } from '@/lib/api';
import { CommunityComment } from '@/lib/types';
import { useAuth } from '@/context/AuthContext';
import { formatPostDate } from '@/lib/dateUtils';

interface PostCommentsThreadProps {
  postId: number;
  onCommentCountChange?: (count: number) => void;
}

export default function PostCommentsThread({
  postId,
  onCommentCountChange,
}: PostCommentsThreadProps) {
  const { user } = useAuth();
  const [comments, setComments] = useState<CommunityComment[]>([]);
  const [loading, setLoading] = useState(true);
  const [newCommentText, setNewCommentText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [replyingToId, setReplyingToId] = useState<number | null>(null);
  const [replyText, setReplyText] = useState('');
  const [submittingReply, setSubmittingReply] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const onCountRef = useRef(onCommentCountChange);
  useEffect(() => {
    onCountRef.current = onCommentCountChange;
  });

  useEffect(() => {
    let cancelled = false;
    dashboardApi
      .getPostComments(postId)
      .then((res) => {
        if (cancelled) return;
        setComments(res.comments);
        onCountRef.current?.(res.comments.length);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg('Comments could not be loaded. Close and open this post to try again.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [postId]);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = newCommentText.trim();
    if (!text || submitting) return;

    setSubmitting(true);
    setErrorMsg('');

    try {
      const res = await dashboardApi.createPostComment(postId, {
        content: text,
      });

      if (res?.comment) {
        const next = [...comments, res.comment];
        setComments(next);
        setNewCommentText('');
        if (onCommentCountChange) {
          onCommentCountChange(next.length);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to submit comment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePostReply = async (parentId: number) => {
    const text = replyText.trim();
    if (!text || submittingReply) return;

    setSubmittingReply(true);
    setErrorMsg('');

    try {
      const res = await dashboardApi.createPostComment(postId, {
        content: text,
        parent_id: parentId,
      });

      if (res?.comment) {
        const next = [...comments, res.comment];
        setComments(next);
        setReplyText('');
        setReplyingToId(null);
        if (onCommentCountChange) {
          onCommentCountChange(next.length);
        }
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to post reply.');
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleDeleteComment = async (commentId: number) => {
    try {
      await dashboardApi.deletePostComment(postId, commentId);
      const next = comments.filter((c) => c.id !== commentId && c.parent_id !== commentId);
      setComments(next);
      if (onCommentCountChange) {
        onCommentCountChange(next.length);
      }
    } catch (err: any) {
      setErrorMsg(err.message || 'Unable to delete comment.');
    }
  };

  const topLevelComments = comments.filter((c) => !c.parent_id);
  const getReplies = (parentId: number) => comments.filter((c) => c.parent_id === parentId);

  const renderComment = (comment: CommunityComment) => {
    const name = comment.resolved_name || comment.author_name;
    const role = comment.resolved_role || comment.author_role || 'Student';
    const canDelete =
      (user?.id && comment.author_id && Number(user.id) === Number(comment.author_id)) ||
      user?.role?.toLowerCase().includes('admin');

    return (
      <>
        <p className={`text-sm ${muted}`}>
          <span className="font-semibold text-neutral-900 dark:text-white">{name}</span>
          {role.toLowerCase() !== 'student' && `, ${role}`}, {formatPostDate(comment.created_at)}
        </p>
        <p className="mt-1 text-base whitespace-pre-wrap break-words">{comment.content}</p>
        <div className="mt-1 flex gap-4">
          {!comment.parent_id && (
            <button
              type="button"
              onClick={() => {
                setReplyText('');
                setReplyingToId(replyingToId === comment.id ? null : comment.id);
              }}
              className={textButton}
            >
              {replyingToId === comment.id ? 'Cancel reply' : 'Reply'}
            </button>
          )}
          {canDelete && (
            <button type="button" aria-label={`Delete comment by ${name}`} onClick={() => handleDeleteComment(comment.id)} className={textButton}>
              Delete
            </button>
          )}
        </div>
      </>
    );
  };

  return (
    <section aria-label="Comments" className="pt-5 border-t border-neutral-200 dark:border-neutral-800">
      <h3 className="text-lg font-bold">Comments ({comments.length})</h3>

      <form onSubmit={handlePostComment} className="mt-3 flex gap-3">
        <input
          type="text"
          aria-label="Write a comment"
          value={newCommentText}
          onChange={(e) => setNewCommentText(e.target.value)}
          maxLength={5000}
          placeholder="Write a comment"
          className={`flex-1 min-w-0 ${field}`}
        />
        <button type="submit" disabled={submitting || !newCommentText.trim()} className={primaryButton}>
          {submitting ? 'Posting...' : 'Comment'}
        </button>
      </form>
      <div className="mt-3 empty:hidden">
        <Notice notice={errorMsg ? { type: 'error', text: errorMsg } : null} />
      </div>

      {loading ? (
        <p className="mt-4 text-base">Loading comments...</p>
      ) : (
        <ul className={`mt-2 ${divided}`}>
          {topLevelComments.map((comment) => {
            const replies = getReplies(comment.id);
            return (
              <li key={comment.id} className="py-4">
                {renderComment(comment)}
                {replyingToId === comment.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      handlePostReply(comment.id);
                    }}
                    className="mt-3 flex gap-3"
                  >
                    <input
                      type="text"
                      autoFocus
                      maxLength={5000}
                      aria-label={`Reply to ${comment.resolved_name || comment.author_name}`}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      className={`flex-1 min-w-0 ${field}`}
                    />
                    <button type="submit" disabled={submittingReply || !replyText.trim()} className={primaryButton}>
                      {submittingReply ? 'Sending...' : 'Send reply'}
                    </button>
                  </form>
                )}
                {replies.length > 0 && (
                  <ul className="mt-4 pl-4 space-y-4 border-l-2 border-neutral-200 dark:border-neutral-700">
                    {replies.map((reply) => (
                      <li key={reply.id}>{renderComment(reply)}</li>
                    ))}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
