'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import RoleGuard from '@/components/RoleGuard';
import { adminApi, dashboardApi } from '@/lib/api';
import { divided, LoadError, muted, page, PageHeader } from '@/components/ui';
import { UserStats } from '@/lib/types';

const ADMIN_PAGES = [
  { href: '/admin/roles', label: 'Accounts', detail: 'See who has an account, change roles and add staff.' },
  { href: '/admin/moderation', label: 'Moderation', detail: 'Approve, hide or delete community posts.' },
  { href: '/admin/analysis', label: 'Polls', detail: 'Read poll results and see who has the most points.' },
  { href: '/admin/logs', label: 'Logs', detail: 'Read the record of changes made on the site.' },
  { href: '/staff/dashboard', label: 'Staff page', detail: 'Publish events and competitions, and answer feedback.' },
  { href: '/staff/merchandise', label: 'Stock and orders', detail: 'Change stock and hand over orders.' },
];

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<UserStats>({
    totalUsers: 0,
    activeStaff: 0,
    studentAccounts: 0,
    guestAccounts: 0,
    adminAccounts: 0,
  });
  const [loading, setLoading] = useState(true);
  const [aiServiceStatus, setAiServiceStatus] = useState<'checking' | 'online' | 'offline'>('checking');
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    loadDashboardStats();
  }, []);

  const loadDashboardStats = async () => {
    setLoading(true);
    const [users, ai] = await Promise.allSettled([adminApi.getUsers(), dashboardApi.getAiStatus()]);
    setFailed(users.status === 'rejected');
    if (users.status === 'fulfilled') setStats(users.value.stats);
    setAiServiceStatus(ai.status === 'fulfilled' && ai.value ? 'online' : 'offline');
    setLoading(false);
  };

  const accounts = [
    { label: 'Students', value: stats.studentAccounts },
    { label: 'Staff', value: stats.activeStaff },
    { label: 'Administrators', value: stats.adminAccounts },
    { label: 'Visitors', value: stats.guestAccounts },
  ];

  return (
    <RoleGuard allowedRoles={['Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Admin" />
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-x-16 gap-y-12">
          <ul className={`border-t border-neutral-200 dark:border-neutral-800 ${divided}`}>
            {ADMIN_PAGES.map(({ href, label, detail }) => (
              <li key={href}>
                <Link href={href} className="block py-4 group">
                  <span className="text-lg font-semibold underline-offset-4 group-hover:underline">{label}</span>
                  <span className={`block text-base ${muted}`}>{detail}</span>
                </Link>
              </li>
            ))}
          </ul>

          <div className="space-y-10">
            <section aria-labelledby="accounts-heading">
              <h2 id="accounts-heading" className="text-xl font-bold mb-3">
                Accounts
              </h2>
              {failed ? (
                <LoadError onRetry={loadDashboardStats}>Account numbers could not be loaded.</LoadError>
              ) : (
                <dl className="space-y-2 text-base">
                  {accounts.map(({ label, value }) => (
                    <div key={label} className="flex justify-between gap-4">
                      <dt>{label}</dt>
                      <dd className="font-semibold">{loading ? '...' : value}</dd>
                    </div>
                  ))}
                  <div className="flex justify-between gap-4 pt-2 border-t border-neutral-300 dark:border-neutral-700">
                    <dt>All accounts</dt>
                    <dd className="font-semibold">{loading ? '...' : stats.totalUsers}</dd>
                  </div>
                </dl>
              )}
            </section>
            <section aria-labelledby="checking-heading">
              <h2 id="checking-heading" className="text-xl font-bold mb-3">
                Post checking
              </h2>
              <p className="text-base">
                {aiServiceStatus === 'checking'
                  ? 'Checking...'
                  : aiServiceStatus === 'online'
                  ? 'New posts are checked by the AI service and a word list.'
                  : 'New posts are checked with a word list. The AI service is on standby.'}
              </p>
            </section>
          </div>
        </div>
      </div>
    </RoleGuard>
  );
}
