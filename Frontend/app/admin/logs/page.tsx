'use client';

import React, { useState, useEffect, useCallback } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { adminApi } from '@/lib/api';
import { divided, field, LoadError, muted, Notice, NoticeMessage, page, PageHeader, secondaryButton, Tabs, textButton } from '@/components/ui';

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'all', label: 'All entries' },
] as const;

const LOG_LINE = /^(\d{4}-\d{2}-\d{2}):(\d{2}:\d{2}:\d{2})\s*(.*)$/;

export default function AuditLogsPage() {
  const [rawLogs, setRawLogs] = useState<string>('');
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
      const data = await adminApi.getAuditLogs({ filter: timeFilter });
      setRawLogs(data);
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

  const handleCopy = () => {
    navigator.clipboard.writeText(rawLogs);
    setCopied(true);
  };

  const handleDownload = () => {
    const blob = new Blob([rawLogs], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `audit-logs-${timeFilter}-${new Date().toISOString().slice(0, 10)}.log`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPreviousDay = async () => {
    try {
      setDownloadingPrevious(true);
      const data = await adminApi.getPreviousDayLogs();
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const dateStr = yesterday.toISOString().slice(0, 10);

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

  const lines = rawLogs
    .split('\n')
    .filter((l) => l.trim() !== '')
    .filter((l) => l.toLowerCase().includes(search.toLowerCase()));

  return (
    <RoleGuard allowedRoles={['Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Logs" intro="Every change made on the site: when, by whom and whether it worked.">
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
            placeholder="Search by address, account or status"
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
              <ol className={`max-h-[60vh] overflow-y-auto border-y border-neutral-200 dark:border-neutral-800 text-sm ${divided}`}>
                {lines.map((line, i) => {
                  const [, day, time, entry] = line.match(LOG_LINE) || [];
                  const failedRequest = /Status: [45]/.test(line);
                  return (
                    <li key={i} className="py-2 flex flex-col sm:flex-row sm:gap-6">
                      {time && (
                        <span className={`shrink-0 tabular-nums ${muted}`}>
                          {timeFilter === 'all' && `${day} `}
                          {time}
                        </span>
                      )}
                      <span className={`min-w-0 break-words ${failedRequest ? 'font-semibold text-rose-700 dark:text-rose-300' : ''}`}>
                        {entry || line}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
        </div>
      </div>
    </RoleGuard>
  );
}
