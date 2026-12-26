'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import Dialog from '@/components/Dialog';
import RoleGuard from '@/components/RoleGuard';
import ActivityList from '@/components/ActivityList';
import { adminApi, dashboardApi, feedbackApi, merchApi } from '@/lib/api';
import {
  divided,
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
import { CommunityPost, FeedbackSubmission, MerchOrder } from '@/lib/types';

const RECENT_ACTIVITY = 8;

interface Overview {
  accounts: { label: string; value: number }[];
  names: Record<string, string>;
  tasks: { href: string; label: string; count: number }[];
  log: string[];
}

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many);

const loadOverview = async (): Promise<Overview> => {
  const [accounts, posts, feedback, orders, log] = await Promise.all([
    adminApi.getUsers(),
    dashboardApi.getPosts({ sort: 'recent' }),
    feedbackApi.getModerationQueue(),
    merchApi.getOrders(),
    adminApi.getAuditLogs({ filter: 'all' }),
  ]);
  const held = (posts.posts as CommunityPost[]).filter((post) => post.moderation_status === 'flagged').length;
  const unanswered = (feedback as FeedbackSubmission[]).filter((item) => (item.status || 'pending') === 'pending').length;
  const toPack = (orders as MerchOrder[]).filter((order) => order.status === 'pending').length;
  const toCollect = (orders as MerchOrder[]).filter((order) => order.status === 'ready_for_pickup').length;

  return {
    accounts: [
      { label: 'Students', value: accounts.stats.studentAccounts },
      { label: 'Staff', value: accounts.stats.activeStaff },
      { label: 'Administrators', value: accounts.stats.adminAccounts },
      { label: 'Visitors', value: accounts.stats.guestAccounts },
    ],
    names: Object.fromEntries(
      accounts.users.map((user: { id: number; name?: string; email: string }) => [user.id, user.name || user.email])
    ),
    tasks: [
      { href: '/admin/moderation', label: plural(held, 'post to review', 'posts to review'), count: held },
      { href: '/staff/dashboard', label: plural(unanswered, 'new feedback message', 'new feedback messages'), count: unanswered },
      { href: '/staff/merchandise', label: plural(toPack, 'order to prepare', 'orders to prepare'), count: toPack },
      { href: '/staff/merchandise', label: plural(toCollect, 'order waiting for pickup', 'orders waiting for pickup'), count: toCollect },
    ],
    log: log.split('\n').filter(Boolean).slice(-RECENT_ACTIVITY).reverse(),
  };
};

export default function AdminDashboardPage() {
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failed, setFailed] = useState(false);
  const [showReset, setShowReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setOverview(await loadOverview());
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleReset = async () => {
    setShowReset(false);
    setResetting(true);
    try {
      const result = await adminApi.resetSandbox();
      setNotice({ type: 'success', text: result.message || 'The demo data was reset.' });
      await load();
    } catch (error) {
      setNotice({ type: 'error', text: error instanceof Error ? error.message : 'The demo data was not reset.' });
    } finally {
      setResetting(false);
    }
  };

  return (
    <RoleGuard allowedRoles={['Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Overview" />
        <div className="mt-6 empty:hidden">
          <Notice notice={notice} onDismiss={() => setNotice(null)} />
        </div>

        {failed ? (
          <div className="mt-8">
            <LoadError onRetry={load}>The overview could not be loaded.</LoadError>
          </div>
        ) : !overview ? (
          <p className="mt-8 text-base">Loading...</p>
        ) : (
          <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-x-16 gap-y-12">
            <div className="space-y-12 min-w-0">
              <section aria-labelledby="tasks-heading">
                <h2 id="tasks-heading" className="text-xl font-bold mb-2">
                  Waiting for someone
                </h2>
                <ul className={divided}>
                  {overview.tasks.map(({ href, label, count }) => (
                    <li key={label}>
                      <Link href={href} className="group py-3 flex items-baseline gap-4 text-base">
                        <span className={`w-8 text-right text-xl font-bold ${count === 0 ? muted : ''}`}>{count}</span>
                        <span className="underline-offset-4 group-hover:underline">{label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>

              <section aria-labelledby="activity-heading">
                <div className="flex items-baseline justify-between gap-4 mb-2">
                  <h2 id="activity-heading" className="text-xl font-bold">
                    Latest activity
                  </h2>
                  <Link href="/admin/logs" className={textButton}>
                    All logs
                  </Link>
                </div>
                {overview.log.length === 0 ? (
                  <p className="text-base">Nothing logged yet.</p>
                ) : (
                  <ActivityList lines={overview.log} names={overview.names} showDay />
                )}
              </section>
            </div>

            <div className="space-y-12">
              <section aria-labelledby="accounts-heading">
                <div className="flex items-baseline justify-between gap-4 mb-3">
                  <h2 id="accounts-heading" className="text-xl font-bold">
                    Accounts
                  </h2>
                  <Link href="/admin/roles" className={textButton}>
                    Manage
                  </Link>
                </div>
                <dl className="space-y-2 text-base">
                  {overview.accounts.map(({ label, value }) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt>{label}</dt>
                      <dd className="font-semibold">{value}</dd>
                    </div>
                  ))}
                </dl>
              </section>

              <section aria-labelledby="reset-heading">
                <h2 id="reset-heading" className="text-xl font-bold mb-2">
                  Demo data
                </h2>
                <p className="mb-4 text-base">The site goes back to its starting data every night. You can also do it now.</p>
                <button type="button" onClick={() => setShowReset(true)} disabled={resetting} className={secondaryButton}>
                  {resetting ? 'Resetting...' : 'Reset demo data'}
                </button>
              </section>
            </div>
          </div>
        )}

        {showReset && (
          <Dialog title="Reset the demo data?" onClose={() => setShowReset(false)} size="max-w-md">
            <p className="text-base">
              This deletes every account that is not a demo account, along with all orders, bookings and feedback. Posts,
              events, polls, competitions and the shop go back to how they started. The Admin, Staff, Student and Guest demo
              accounts stay. It cannot be undone.
            </p>
            <div className="mt-5 flex justify-end gap-3">
              <button type="button" onClick={() => setShowReset(false)} className={secondaryButton}>
                Cancel
              </button>
              <button type="button" onClick={handleReset} className={primaryButton}>
                Reset demo data
              </button>
            </div>
          </Dialog>
        )}
      </div>
    </RoleGuard>
  );
}
