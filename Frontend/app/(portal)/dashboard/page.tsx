'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';
import { dashboardApi, eventsApi, pollsApi, calendarApi, rewardsApi } from '@/lib/api';
import RoleGuard from '@/components/RoleGuard';
import { EventItem, PollItem, CommunityPost } from '@/lib/types';
import {
  CampusCalendar,
  CalendarEntry,
  EventsList,
  CommunityFeed,
  ActivePollsWidget,
  InterestsEditor,
  CreatePostModal,
  OpenCompetition,
  WeekOverview,
  StudyPodBookingModal,
  GuildCardModal,
  CampusNewsWidget,
} from '@/components/dashboard';
import { CampusNewsArticle } from '@/components/dashboard/CampusNewsWidget';
import { errorText, usePostComposer, useUpvote } from '@/hooks/useCommunityPosts';
import { LoadError, Notice, NoticeMessage } from '@/components/ui';

export default function StudentDashboardPage() {
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);
  const [notice, setNotice] = useState<NoticeMessage | null>(null);
  const [rsvpBusyId, setRsvpBusyId] = useState<number | null>(null);
  const [events, setEvents] = useState<EventItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [posts, setPosts] = useState<CommunityPost[]>([]);
  const [newsArticles, setNewsArticles] = useState<CampusNewsArticle[]>([]);
  const [points, setPoints] = useState<number | null>(null);

  const [interests, setInterests] = useState<string[]>([]);

  const [showStudyPodModal, setShowStudyPodModal] = useState(false);
  const [showGuildPerksModal, setShowGuildPerksModal] = useState(false);

  const [currentMonthDate, setCurrentMonthDate] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [calendarEntries, setCalendarEntries] = useState<CalendarEntry[]>([]);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string | null>(null);

  const [votingPollId, setVotingPollId] = useState<number | null>(null);
  const [votedPolls, setVotedPolls] = useState<Record<number, number>>({});

  const loadDashboardData = useCallback(async () => {
    try {
      const data = await dashboardApi.getFeed({ newsLimit: 5, eventsLimit: 5, pollsLimit: 3 });
      setEvents(data.events || []);
      setPolls(data.polls || []);
      const votedMap: Record<number, number> = {};
      (data.polls || []).forEach((p: PollItem) => {
        if (p.userVotedOptionId) votedMap[p.id] = Number(p.userVotedOptionId);
      });
      setVotedPolls(votedMap);
      setNewsArticles(data.news || []);
      setPosts(data.posts || []);
      setCalendarEntries(data.calendar || []);
      setInterests(data.interests || []);
      setLoadFailed(false);
    } catch {
      setLoadFailed(true);
    } finally {
      setLoading(false);
    }
  }, []);

  const userId = user?.id;
  const loadPoints = useCallback(async () => {
    if (!userId) return;
    setPoints(await rewardsApi.getPoints(userId).catch(() => null));
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    loadDashboardData();
    loadPoints();
  }, [userId, loadDashboardData, loadPoints]);

  useEffect(() => {
    const dateParam = new URLSearchParams(window.location.search).get('date');
    if (!dateParam || !/^\d{4}-\d{2}-\d{2}$/.test(dateParam)) return;
    const [year, month] = dateParam.split('-').map(Number);
    setSelectedCalendarDate(dateParam);
    setCurrentMonthDate(new Date(year, month - 1, 1));
  }, []);

  const applyPollUpdate = (pollId: number, pollData: any, userVotedOptionId: number | null) => {
    setPolls((prev) =>
      prev.map((p) => {
        if (Number(p.id) === Number(pollId)) {
          const total = (pollData.options || []).reduce(
            (acc: number, item: any) => acc + (Number(item.vote_count ?? item.voteCount) || 0),
            0
          );
          const updatedOptions = (pollData.options || []).map((o: any) => {
            const count = Number(o.vote_count ?? o.voteCount) || 0;
            const percent = total > 0 ? Math.round((count / total) * 100) : 0;
            return {
              ...o,
              id: Number(o.id),
              vote_count: count,
              percentage: percent,
              percent,
            };
          });
          const totalVotes = updatedOptions.reduce((s: number, o: any) => s + (o.vote_count || 0), 0);
          return {
            ...p,
            ...pollData,
            id: Number(pollId),
            totalVotes,
            userVotedOptionId,
            options: updatedOptions,
          };
        }
        return p;
      })
    );
  };

  const handleVotePoll = async (pollId: number, optionId: number) => {
    setVotingPollId(pollId);
    const isRetracting = Number(votedPolls[pollId]) === Number(optionId);
    try {
      const res = isRetracting ? await pollsApi.retractVote(pollId) : await pollsApi.vote(pollId, optionId);
      const votedOptionId = isRetracting || res.retracted ? null : optionId;
      setVotedPolls((prev) => {
        const next = { ...prev };
        if (votedOptionId === null) delete next[pollId];
        else next[pollId] = votedOptionId;
        return next;
      });
      applyPollUpdate(pollId, res.poll, votedOptionId);
    } catch (error) {
      setNotice({ type: 'error', text: `Your vote was not saved. ${errorText(error)}` });
    } finally {
      setVotingPollId(null);
    }
  };

  const handleRsvp = async (eventId: number, going: boolean) => {
    setRsvpBusyId(eventId);
    try {
      const result = await eventsApi.setRsvp(eventId, going);
      setEvents((prev) => prev.map((ev) => (ev.id === eventId ? { ...ev, ...result } : ev)));
    } catch (error) {
      setNotice({ type: 'error', text: `Your RSVP was not saved. ${errorText(error)}` });
    } finally {
      setRsvpBusyId(null);
    }
  };

  const handleSaveInterests = async (next: string[]) => {
    await dashboardApi.saveInterests(next);
    await loadDashboardData();
  };

  const handleUpvotePost = useUpvote(posts, setPosts, (text) => setNotice({ type: 'error', text }));
  const composer = usePostComposer((post, text) => {
    setPosts((prev) => [post, ...prev]);
    setNotice({ type: 'success', text });
  });

  const handleCreateCalendarEvent = async (payload: {
    title: string;
    date: string;
    time?: string;
    category?: string;
  }) => {
    const created = await calendarApi.create(payload);
    setCalendarEntries((prev) => [...prev, created]);
    return created;
  };

  const handleUpdateCalendarEvent = async (
    id: number,
    payload: { title?: string; date?: string; time?: string | null; category?: string }
  ) => {
    const updated = await calendarApi.update(id, payload);
    setCalendarEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...updated } : item))
    );
    return updated;
  };

  const handleDeleteCalendarEvent = async (id: number) => {
    await calendarApi.delete(id);
    setCalendarEntries((prev) => prev.filter((item) => item.id !== id));
  };

  const studentDisplayName = user?.firstName || user?.name || 'Student';

  return (
    <RoleGuard allowedRoles={['Student', 'Staff', 'Admin', 'Master Admin']}>
      <WeekOverview
        firstName={studentDisplayName}
        entries={calendarEntries}
        status={loading ? 'loading' : loadFailed ? 'error' : 'ready'}
        points={points}
        onBookStudyPod={() => setShowStudyPodModal(true)}
        onOpenPerks={() => setShowGuildPerksModal(true)}
      />

      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-10 space-y-10">
        {loadFailed && <LoadError onRetry={loadDashboardData}>Your dashboard could not be loaded.</LoadError>}

        <Notice notice={notice} onDismiss={() => setNotice(null)} />

        {!loading && !loadFailed && (
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-x-16 gap-y-12">
            <div className="space-y-12 min-w-0">
              <EventsList events={events} rsvpBusyId={rsvpBusyId} onRsvp={handleRsvp} />
              <CampusNewsWidget articles={newsArticles} />
              <CommunityFeed posts={posts} onCreatePostClick={composer.open} onUpvotePost={handleUpvotePost} />
              <InterestsEditor interests={interests} onSave={handleSaveInterests} />
            </div>

            <div className="space-y-12 min-w-0">
              <CampusCalendar
                currentMonthDate={currentMonthDate}
                calendarEntries={calendarEntries}
                selectedCalendarDate={selectedCalendarDate}
                onMonthChange={setCurrentMonthDate}
                onSelectDate={setSelectedCalendarDate}
                onCreateEvent={handleCreateCalendarEvent}
                onUpdateEvent={handleUpdateCalendarEvent}
                onDeleteEvent={handleDeleteCalendarEvent}
              />
              <OpenCompetition />
              <ActivePollsWidget polls={polls} votedPolls={votedPolls} busyPollId={votingPollId} onVote={handleVotePoll} />
            </div>
          </div>
        )}

        {/* Create Post Modal */}
        <CreatePostModal {...composer.modalProps} />

        {/* Study Pod Booking Modal */}
        <StudyPodBookingModal
          isOpen={showStudyPodModal}
          onClose={() => setShowStudyPodModal(false)}
          onBookingCancelled={(id) => {
            setCalendarEntries((prev) => prev.filter((entry) => !(entry.category === 'Study Space' && entry.id === id)));
            loadPoints();
          }}
          onBookingComplete={(res) => {
            loadPoints();
            setCalendarEntries((prev) => [
              ...prev,
              {
                id: res.id,
                date: res.reservation_date,
                time: res.time_slot.split(' - ')[0],
                title: `Study pod: ${res.pod_name}`,
                location: res.building,
                type: 'event',
                category: 'Study Space',
              },
            ]);
          }}
        />

        {/* Guild offers */}
        <GuildCardModal
          isOpen={showGuildPerksModal}
          onClose={() => setShowGuildPerksModal(false)}
        />
      </div>
    </RoleGuard>
  );
}
