'use client';

import React, { useState, useEffect, useCallback } from 'react';
import RoleGuard from '@/components/RoleGuard';
import ActivityList from '@/components/ActivityList';
import { adminApi } from '@/lib/api';
import { copyText } from '@/lib/clipboard';
import { toIsoDate } from '@/lib/classSessions';
import { parseActivity } from '@/lib/activity';
import { field, LoadError, muted, Notice, NoticeMessage, page, PageHeader, secondaryButton, Tabs, textButton } from '@/components/ui';

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'all', label: 'All entries' },
] as const;

export default function AuditLogsPage() {
  const [rawLogs, setRawLogs] = useState<string>('');
  const [names, setNames] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [copied, setCopied] = useState(false);
  const [timeFilter, setTimeFilter] = useState<'today' | 'all'>('today');
  const [downloadingPrevious, setDownloadingPrevious] = useState(false);
  const [notification, setNotification] = useState<NoticeMessage | null>(null);

  const fetchAuditLogs = useCallback(async () => {
    try {
      setLoading(true);
      setLoadError('');
      setCopied(false);
      const [log, accounts] = await Promise.all([adminApi.getAuditLogs({ filter: timeFilter }), adminApi.getUsers()]);
      setNames(
        Object.fromEntries(
          accounts.users.map((user: { id: number; name?: string; email: string }) => [user.id, user.name || user.email])
        )
      );
      setRawLogs(log);
    } catch (error) {
      setRawLogs('');
      setLoadError(error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setLoading(false);
    }
  }, [timeFilter]);

  useEffect(() => {
    fetchAuditLogs();
  }, [fetchAuditLogs]);

  const handleCopy = async () => {
    if (await copyText(rawLogs)) setCopied(true);
    else setNotification({ type: 'error', text: 'Your browser blocked copying. Use Download instead.' });
  };

  const handleDownload = () => {
    const blob = new Blob([rawLogs], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${timeFilter}-${toIsoDate(new Date())}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPreviousDay = async () => {
    try {
      setDownloadingPrevious(true);
      const data = await adminApi.getPreviousDayLogs();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const dateStr = toIsoDate(yesterday);

      const blob = new Blob([data], { type: 'text/plain' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `audit-logs-previous-day-${dateStr}.log`;
      a.click();
      URL.revokeObjectURL(url);

      setNotification({
        type: 'success',
        text: `Yesterday's log (${dateStr}) was downloaded.`,
      });
    } catch (err: any) {
      setNotification({
        type: 'error',
        text: err.message || "Yesterday's log could not be downloaded.",
      });
    } finally {
      setDownloadingPrevious(false);
    }
  };

  const query = search.trim().toLowerCase();
  const lines = rawLogs
    .split('\n')
    .filter((line) => {
      if (!line.trim()) return false;
      const entry = parseActivity(line);
      const text = entry ? `${names[entry.userId ?? ''] ?? ''} ${entry.action} ${entry.problem}` : line;
      return text.toLowerCase().includes(query);
    })
    .reverse();

  return (
    <RoleGuard allowedRoles={['Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Logs" intro="Every sign-in and change made on the site, newest first. The download has the full technical record.">
          <button type="button" onClick={handleDownload} disabled={!rawLogs} className={secondaryButton}>
            Download
          </button>
          <button type="button" onClick={handleDownloadPreviousDay} disabled={downloadingPrevious} className={secondaryButton}>
            {downloadingPrevious ? 'Downloading...' : 'Download yesterday'}
          </button>
        </PageHeader>

        <div className="mt-6 empty:hidden">
          <Notice notice={notification} onDismiss={() => setNotification(null)} />
        </div>

        <div className="mt-6">
          <Tabs tabs={TABS} active={timeFilter} onChange={setTimeFilter} />
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
          <input
            type="search"
            aria-label="Search the log"
            placeholder="Search by name or action"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`w-full max-w-md ${field}`}
          />
          <button type="button" onClick={fetchAuditLogs} disabled={loading} className={textButton}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button type="button" onClick={handleCopy} disabled={!rawLogs} className={textButton}>
            {copied ? 'Copied' : 'Copy all'}
          </button>
        </div>

        <div className="mt-6">
          {loadError ? (
            <LoadError onRetry={fetchAuditLogs}>The log could not be loaded. {loadError}</LoadError>
          ) : lines.length === 0 ? (
            <p className="text-base">
              {loading ? 'Loading the log...' : search ? 'No entries match.' : timeFilter === 'today' ? 'Nothing logged today yet.' : 'The log is empty.'}
            </p>
          ) : (
            <>
              <p className={`mb-2 text-sm ${muted}`}>
                {lines.length} {lines.length === 1 ? 'entry' : 'entries'}
              </p>
              <div className="border-y border-neutral-200 dark:border-neutral-800">
                <ActivityList lines={lines} names={names} showDay={timeFilter === 'all'} />
              </div>
            </>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
