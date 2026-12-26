'use client';

import React, { useState, useEffect } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { adminApi } from '@/lib/api';
import CreatePollDialog from '@/components/CreatePollDialog';
import { divided, LoadError, muted, Notice, NoticeMessage, page, PageHeader, primaryButton, secondaryButton } from '@/components/ui';

interface PollAnalysisItem {
  id: number;
  title: string;
  description?: string;
  totalVotes: number;
  status?: string;
  endDate?: string;
  options: Array<{
    id: number;
    name: string;
    votes: number;
    percentage: number;
    color?: string;
  }>;
}

interface StudentLeaderboardItem {
  id: number;
  name: string;
  studentId: string;
  totalPoints: number;
  lastUpdated?: string;
}

interface StatsSummary {
  activePolls: number;
  votesToday: number;
  totalStudents: number;
}

export default function AnalysisPage() {
  const [polls, setPolls] = useState<PollAnalysisItem[]>([]);
  const [students, setStudents] = useState<StudentLeaderboardItem[]>([]);
  const [stats, setStats] = useState<StatsSummary>({
    activePolls: 0,
    votesToday: 0,
    totalStudents: 0,
  });
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [notification, setNotification] = useState<NoticeMessage | null>(null);
  useEffect(() => {
    loadAnalysisData();
  }, []);

  const loadAnalysisData = async () => {
    setLoading(true);
    const [pollsResult, studentsResult, statsResult] = await Promise.allSettled([
      adminApi.getPollsAnalysis(),
      adminApi.getStudentsAnalysis(),
      adminApi.getStatsAnalysis(),
    ]);
    if (pollsResult.status === 'fulfilled') setPolls(pollsResult.value);
    if (studentsResult.status === 'fulfilled') setStudents(studentsResult.value);
    if (statsResult.status === 'fulfilled') setStats(statsResult.value);
    setLoadFailed([pollsResult, studentsResult, statsResult].some((r) => r.status === 'rejected'));
    setLoading(false);
  };

  const totalVotes = polls.reduce((sum, poll) => sum + (poll.totalVotes || 0), 0);

  return (
    <RoleGuard allowedRoles={['Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader
          title="Polls"
          intro={loading || loadFailed ? undefined : `${stats.votesToday || 0} votes today, ${totalVotes} in total across ${polls.length} ${polls.length === 1 ? 'poll' : 'polls'}.`}
        >
          <button type="button" onClick={loadAnalysisData} disabled={loading} className={secondaryButton}>
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
          <button type="button" onClick={() => setShowCreateModal(true)} className={primaryButton}>
            New poll
          </button>
        </PageHeader>

        <div className="mt-6 empty:hidden">
          <Notice notice={notification} onDismiss={() => setNotification(null)} />
        </div>

        {loadFailed && (
          <div className="mt-6">
            <LoadError onRetry={loadAnalysisData}>Some results could not be loaded.</LoadError>
          </div>
        )}

        <div className="mt-8 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-x-16 gap-y-12">
          <section aria-labelledby="results-heading">
            <h2 id="results-heading" className="text-xl font-bold">
              Results
            </h2>
            {polls.length === 0 ? (
              <p className="py-4 text-base">{loading ? 'Loading results...' : 'No polls yet.'}</p>
            ) : (
              <ul className={divided}>
                {polls.map((poll) => (
                  <li key={poll.id} className="py-6">
                    <h3 className="text-lg font-semibold">{poll.title}</h3>
                    <p className={`text-sm ${muted}`}>
                      {poll.totalVotes} {poll.totalVotes === 1 ? 'vote' : 'votes'}
                    </p>
                    <ul className="mt-4 space-y-3">
                      {poll.options.map((option) => (
                        <li key={option.id}>
                          <p className="flex justify-between gap-4 text-base">
                            <span>{option.name}</span>
                            <span>
                              {option.votes} {option.votes === 1 ? 'vote' : 'votes'}
                              {poll.totalVotes > 0 && `, ${option.percentage}%`}
                            </span>
                          </p>
                          <div className="mt-1 h-2 bg-neutral-200 dark:bg-neutral-800">
                            <div className="h-full bg-[#E12744]" style={{ width: `${option.percentage}%` }} />
                          </div>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="points-heading">
            <h2 id="points-heading" className="text-xl font-bold">
              Most points
            </h2>
            {students.length === 0 ? (
              <p className="py-4 text-base">{loading ? 'Loading students...' : 'No student has points yet.'}</p>
            ) : (
              <ol className={`mt-2 ${divided}`}>
                {students.map((student, index) => (
                  <li key={student.id} className="py-3 flex gap-4 text-base">
                    <span className={`w-5 text-right ${muted}`}>{index + 1}</span>
                    <span className="flex-1 min-w-0">
                      <span className="font-semibold">{student.name}</span>
                      {student.studentId && <span className={`block text-sm ${muted}`}>{student.studentId}</span>}
                    </span>
                    <span>{student.totalPoints}</span>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>

        {showCreateModal && (
          <CreatePollDialog
            onClose={() => setShowCreateModal(false)}
            onCreated={(title) => {
              setShowCreateModal(false);
              setNotification({ type: 'success', text: `"${title}" is published.` });
              loadAnalysisData();
            }}
          />
        )}
      </div>
    </RoleGuard>
  );
}
