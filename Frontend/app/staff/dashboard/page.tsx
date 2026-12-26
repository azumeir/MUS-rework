'use client';

import React, { useState, useEffect } from 'react';
import RoleGuard from '@/components/RoleGuard';
import { FEEDBACK_TOPICS } from '@/lib/feedback';
import { eventsApi, pollsApi, feedbackApi } from '@/lib/api';
import { Competition, EventItem, PollItem, FeedbackSubmission } from '@/lib/types';
import { formatClock, formatDay, formatWhen } from '@/lib/dateUtils';
import { useFormSubmit } from '@/hooks/useFormSubmit';
import { toIsoDate } from '@/lib/classSessions';
import { COPY_FAILED, copyText } from '@/lib/clipboard';
import CreatePollDialog from '@/components/CreatePollDialog';
import Dialog from '@/components/Dialog';
import {
  divided,
  FormField,
  muted,
  Notice,
  NoticeMessage,
  page,
  PageHeader,
  primaryButton,
  secondaryButton,
  SelectField,
  Tabs,
  TextAreaField,
  textButton,
} from '@/components/ui';

const TABS = [
  { id: 'feedback', label: 'Feedback' },
  { id: 'events', label: 'Events' },
  { id: 'polls', label: 'Polls' },
  { id: 'competitions', label: 'Competitions' },
] as const;

const FEEDBACK_STATUS: Record<string, string> = {
  pending: 'New',
  in_review: 'Being looked at',
  resolved: 'Resolved',
  skipped: 'Skipped',
};

const FEEDBACK_ACTIONS = [
  { status: 'in_review', label: 'Mark as being looked at' },
  { status: 'resolved', label: 'Resolve' },
  { status: 'skipped', label: 'Skip' },
];

const EMPTY_EVENT = { title: '', type: 'Campus Event', date: '', start_time: '', capacity: '', venue: '', description: '' };
const EMPTY_COMPETITION = {
  title: '',
  hosts: 'Murdoch Guild Team',
  reward: '500 points and a certificate',
  venue: 'Boola Katitjin',
  maxParticipants: 100,
  due: '',
  description: '',
};

export default function StaffDashboardPage() {
  const [events, setEvents] = useState<EventItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [feedbackQueue, setFeedbackQueue] = useState<FeedbackSubmission[]>([]);
  const [feedbackFilter, setFeedbackFilter] = useState('pending');
  const [respondingToId, setRespondingToId] = useState<number | null>(null);
  const [moderatorReply, setModeratorReply] = useState<string>('');
  const [selectedAttachment, setSelectedAttachment] = useState<FeedbackSubmission | null>(null);
  const [tab, setTab] = useState<(typeof TABS)[number]['id']>('feedback');
  const [loading, setLoading] = useState(true);

  const [showEventModal, setShowEventModal] = useState(false);
  const [newEvent, setNewEvent] = useState(EMPTY_EVENT);

  const [showPollModal, setShowPollModal] = useState(false);
  const [showCompetitionModal, setShowCompetitionModal] = useState(false);
  const [newCompetition, setNewCompetition] = useState(EMPTY_COMPETITION);

  const [qrModalData, setQrModalData] = useState<{
    title: string;
    type: 'participation' | 'reward';
    compTitle: string;
    token: string;
    qrDataUrl: string;
    extraInfo?: string;
  } | null>(null);
  const [copiedToken, setCopiedToken] = useState('');

  const form = useFormSubmit();
  const [notification, setNotification] = useState<NoticeMessage | null>(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    const [eventsResult, pollsResult, competitionsResult, feedbackResult] = await Promise.allSettled([
      eventsApi.getAll(),
      pollsApi.getAll(),
      eventsApi.getCompetitions(),
      feedbackApi.getModerationQueue(),
    ]);
    if (eventsResult.status === 'fulfilled') setEvents(eventsResult.value);
    if (pollsResult.status === 'fulfilled') setPolls(pollsResult.value);
    if (competitionsResult.status === 'fulfilled') setCompetitions(competitionsResult.value);
    if (feedbackResult.status === 'fulfilled') setFeedbackQueue(feedbackResult.value);

    const failed = [
      eventsResult.status === 'rejected' && 'events',
      pollsResult.status === 'rejected' && 'polls',
      competitionsResult.status === 'rejected' && 'competitions',
      feedbackResult.status === 'rejected' && 'feedback',
    ].filter(Boolean);
    if (failed.length > 0) {
      setNotification({ type: 'error', text: `Could not load ${failed.join(', ')}. Refresh the page to try again.` });
    }
    setLoading(false);
  };

  const handleCreateEvent = (e: React.FormEvent) =>
    form.submit(e, async () => {
      const formData = new FormData();
      formData.append('data', JSON.stringify({ ...newEvent, capacity: newEvent.capacity ? Number(newEvent.capacity) : null }));
      await eventsApi.createEvent(formData);

      setNotification({ type: 'success', text: 'The event is published.' });
      setShowEventModal(false);
      setNewEvent(EMPTY_EVENT);
      loadData();
    });

  const handleCreateCompetition = (e: React.FormEvent) =>
    form.submit(e, async () => {
      const hostList = newCompetition.hosts.split(',').map((h) => h.trim()).filter(Boolean);
      await eventsApi.createCompetition({
        title: newCompetition.title,
        hosts: hostList,
        reward: newCompetition.reward,
        venue: newCompetition.venue,
        maxParticipants: Number(newCompetition.maxParticipants) || 50,
        due: newCompetition.due || undefined,
        description: newCompetition.description,
      });

      setNotification({ type: 'success', text: 'The competition is published. Its join and reward codes are ready.' });
      setShowCompetitionModal(false);
      setNewCompetition(EMPTY_COMPETITION);
      loadData();
    });

  const handleDeleteCompetition = async (id: number) => {
    if (!confirm('Delete this competition?')) return;
    try {
      await eventsApi.deleteCompetition(id);
      setNotification({ type: 'success', text: 'The competition was deleted.' });
      loadData();
    } catch (err: any) {
      setNotification({ type: 'error', text: err.message || 'Failed to delete competition.' });
    }
  };

  const handleDeleteEvent = async (id: number) => {
    if (!confirm('Delete this event?')) return;
    try {
      await eventsApi.deleteEvent(id);
      setNotification({ type: 'success', text: 'The event was deleted.' });
      loadData();
    } catch (err: any) {
      setNotification({ type: 'error', text: err.message || 'Failed to delete event.' });
    }
  };

  const handleDeletePoll = async (id: number) => {
    if (!confirm('Delete this poll and its votes?')) return;
    try {
      await pollsApi.deletePoll(id);
      setNotification({ type: 'success', text: 'The poll was deleted.' });
      loadData();
    } catch (err: any) {
      setNotification({ type: 'error', text: err.message || 'Failed to delete poll.' });
    }
  };

  const handleUpdateFeedbackStatus = async (id: number, status: string, responseText?: string) => {
    try {
      await feedbackApi.updateFeedbackStatus(id, {
        status,
        moderatorResponse: responseText,
      });
      setNotification({
        type: 'success',
        text: `Feedback marked as ${FEEDBACK_STATUS[status].toLowerCase()}.`,
      });
      setRespondingToId(null);
      setModeratorReply('');
      loadData();
    } catch (err: any) {
      setNotification({ type: 'error', text: err.message || 'Failed to update feedback status.' });
    }
  };

  const handleDeleteFeedback = async (id: number) => {
    if (!confirm('Delete this feedback for good?')) return;
    try {
      await feedbackApi.deleteFeedback(id);
      setNotification({ type: 'success', text: 'The feedback was deleted.' });
      loadData();
    } catch (err: any) {
      setNotification({ type: 'error', text: err.message || 'Failed to delete feedback.' });
    }
  };

  const openQrModal = async (comp: Competition, kind: 'participation' | 'reward') => {
    const token = kind === 'reward' ? comp.rewardToken : comp.participationToken;
    if (!token) {
      setNotification({ type: 'error', text: 'This competition has no code yet. Refresh the page to try again.' });
      return;
    }
    const { default: QRCode } = await import('qrcode');
    const qrDataUrl = await QRCode.toDataURL(token, { width: 320, margin: 2 });
    setQrModalData({
      title: kind === 'reward' ? 'Reward code' : 'Join code',
      type: kind,
      compTitle: comp.title,
      token,
      qrDataUrl,
      extraInfo:
        kind === 'reward'
          ? `Gives registered students ${comp.rewardPoints} points, once each. Show it after they take part.`
          : `Students scan this to register.${comp.venue ? ` Venue: ${comp.venue}` : ''}`,
    });
  };

  const filteredFeedback = feedbackQueue.filter((item) => {
    if (feedbackFilter === 'all') return true;
    return (item.status || 'pending').toLowerCase() === feedbackFilter.toLowerCase();
  });

  const emptyText = (text: string) => <p className="py-6 text-base">{loading ? 'Loading...' : text}</p>;

  return (
    <RoleGuard allowedRoles={['Staff', 'Admin', 'Master Admin']}>
      <div className={page}>
        <PageHeader title="Feedback and events">
          <button type="button" onClick={() => { form.clearError(); setShowEventModal(true); }} className={secondaryButton}>
            New event
          </button>
          <button type="button" onClick={() => setShowPollModal(true)} className={secondaryButton}>
            New poll
          </button>
          <button type="button" onClick={() => { form.clearError(); setShowCompetitionModal(true); }} className={secondaryButton}>
            New competition
          </button>
        </PageHeader>

        <div className="mt-6 empty:hidden">
          <Notice notice={notification} onDismiss={() => setNotification(null)} />
        </div>

        <div className="mt-8">
          <Tabs tabs={TABS} active={tab} onChange={setTab} />
        </div>

        {tab === 'feedback' && (
          <section aria-label="Feedback" className="mt-6">
            <SelectField
              id="feedback-filter"
              label="Show"
              value={feedbackFilter}
              onChange={(e) => setFeedbackFilter(e.target.value)}
              className="max-w-60"
            >
              <option value="all">All feedback</option>
              {Object.entries(FEEDBACK_STATUS).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </SelectField>

            {filteredFeedback.length === 0 ? (
              emptyText(feedbackFilter === 'pending' ? 'No new feedback.' : 'No feedback here.')
            ) : (
              <ul className={`mt-4 ${divided}`}>
                {filteredFeedback.map((sub) => {
                  const status = (sub.status || 'pending').toLowerCase();
                  const isResponding = respondingToId === sub.id;
                  return (
                    <li key={sub.id} className="py-6">
                      <h2 className="text-lg font-semibold">
                        {FEEDBACK_TOPICS[sub.category] || sub.category}
                        {sub.facilityLocation && `, ${sub.facilityLocation}`}
                      </h2>
                      <p className={`text-sm ${muted}`}>
                        {[
                          FEEDBACK_STATUS[status] || status,
                          sub.contactEmail || (sub.userId ? `account ${sub.userId}` : 'no name given'),
                          sub.createdAt && formatWhen(sub.createdAt),
                          sub.rating && `rated ${sub.rating} out of 5`,
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </p>
                      <p className="mt-2 max-w-3xl text-base whitespace-pre-wrap break-words">{sub.message || sub.comments}</p>
                      {sub.attachmentBase64 && (
                        <button type="button" onClick={() => setSelectedAttachment(sub)} className={`mt-2 ${textButton}`}>
                          Open attachment
                        </button>
                      )}
                      {sub.moderatorResponse && !isResponding && (
                        <div className="mt-3 max-w-3xl pl-4 border-l-2 border-[#E12744] text-base">
                          <p className="font-semibold">Reply sent</p>
                          <p className="whitespace-pre-wrap break-words">{sub.moderatorResponse}</p>
                        </div>
                      )}

                      {isResponding ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleUpdateFeedbackStatus(sub.id!, 'resolved', moderatorReply);
                          }}
                          className="mt-4 max-w-3xl space-y-3"
                        >
                          <TextAreaField
                            id={`reply-${sub.id}`}
                            label="Reply to the student"
                            required
                            autoFocus
                            value={moderatorReply}
                            onChange={(e) => setModeratorReply(e.target.value)}
                          />
                          <div className="flex gap-3">
                            <button type="submit" className={primaryButton}>
                              Send and resolve
                            </button>
                            <button type="button" onClick={() => setRespondingToId(null)} className={secondaryButton}>
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                          <button
                            type="button"
                            onClick={() => {
                              setRespondingToId(sub.id!);
                              setModeratorReply(sub.moderatorResponse || '');
                            }}
                            className={textButton}
                          >
                            {sub.moderatorResponse ? 'Edit reply' : 'Reply'}
                          </button>
                          {FEEDBACK_ACTIONS.filter((action) => action.status !== status).map((action) => (
                            <button
                              key={action.status}
                              type="button"
                              onClick={() => handleUpdateFeedbackStatus(sub.id!, action.status)}
                              className={textButton}
                            >
                              {action.label}
                            </button>
                          ))}
                          <button type="button" onClick={() => handleDeleteFeedback(sub.id!)} className={textButton}>
                            Delete
                          </button>
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        )}

        {tab === 'events' && (
          <section aria-label="Events">
            {events.length === 0 ? (
              emptyText('No events yet.')
            ) : (
              <ul className={divided}>
                {events.map((ev) => (
                  <li key={ev.id} className="py-5 flex items-start justify-between gap-6">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">{ev.title}</h2>
                      <p className={`text-sm ${muted}`}>
                        {formatDay(ev.date)}
                        {ev.start_time && `, ${formatClock(ev.start_time)}`}, {ev.venue}. {ev.rsvp_count ?? 0}
                        {ev.capacity ? ` of ${ev.capacity}` : ''} going
                      </p>
                      <p className="mt-1 max-w-3xl text-base line-clamp-2">{ev.description}</p>
                    </div>
                    <button type="button" aria-label={`Delete ${ev.title}`} onClick={() => handleDeleteEvent(ev.id)} className={textButton}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'polls' && (
          <section aria-label="Polls">
            {polls.length === 0 ? (
              emptyText('No polls yet.')
            ) : (
              <ul className={divided}>
                {polls.map((poll) => (
                  <li key={poll.id} className="py-5 flex items-start justify-between gap-6">
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold">{poll.title}</h2>
                      <ul className="mt-1 text-base">
                        {(poll.options || []).map((opt) => (
                          <li key={opt.id}>
                            {opt.name || opt.label}: {opt.vote_count ?? 0} {opt.vote_count === 1 ? 'vote' : 'votes'}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <button type="button" aria-label={`Delete ${poll.title}`} onClick={() => handleDeletePoll(poll.id)} className={textButton}>
                      Delete
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {tab === 'competitions' && (
          <section aria-label="Competitions">
            {competitions.length === 0 ? (
              emptyText('No competitions yet.')
            ) : (
              <ul className={divided}>
                {competitions.map((comp) => (
                  <li key={comp.id} className="py-5">
                    <h2 className="text-lg font-semibold">{comp.title}</h2>
                    <p className={`text-sm ${muted}`}>
                      {[
                        comp.due && `closes ${formatWhen(comp.due)}`,
                        comp.venue,
                        `${comp.participantsCount}${comp.max_participants ? ` of ${comp.max_participants}` : ''} joined`,
                        comp.reward && `reward: ${comp.reward}`,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </p>
                    <p className="mt-1 max-w-3xl text-base line-clamp-2">{comp.description}</p>
                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2">
                      <button type="button" onClick={() => openQrModal(comp, 'participation')} className={textButton}>
                        Show join code
                      </button>
                      <button type="button" onClick={() => openQrModal(comp, 'reward')} className={textButton}>
                        Show reward code
                      </button>
                      <button type="button" aria-label={`Delete ${comp.title}`} onClick={() => handleDeleteCompetition(comp.id)} className={textButton}>
                        Delete
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        {selectedAttachment && (
          <Dialog title="Attachment" onClose={() => setSelectedAttachment(null)} size="max-w-2xl">
            {selectedAttachment.attachmentMimeType?.startsWith('image/') ? (
              <img src={selectedAttachment.attachmentBase64} alt={`Sent with ${selectedAttachment.category} feedback`} className="max-h-[70vh] w-auto max-w-full mx-auto" />
            ) : (
              <a
                href={selectedAttachment.attachmentBase64}
                download={selectedAttachment.attachmentOriginalName || 'attachment'}
                className={textButton}
              >
                Download {selectedAttachment.attachmentOriginalName || 'the file'}
              </a>
            )}
          </Dialog>
        )}

        {qrModalData && (
          <Dialog title={`${qrModalData.title} for ${qrModalData.compTitle}`} intro={qrModalData.extraInfo} onClose={() => setQrModalData(null)} size="max-w-md">
            <img src={qrModalData.qrDataUrl} alt={qrModalData.title} className="w-64 h-64 mx-auto rounded-sm" />
            <p className="mt-4 text-base font-semibold break-all">{qrModalData.token}</p>
            <div className="mt-4 flex flex-wrap items-center gap-5">
              <a href={qrModalData.qrDataUrl} download={`${qrModalData.type}_qr.png`} className={primaryButton}>
                Download image
              </a>
              <button
                type="button"
                onClick={async () => setCopiedToken((await copyText(qrModalData.token)) ? qrModalData.token : COPY_FAILED)}
                className={textButton}
              >
                {copiedToken === qrModalData.token ? 'Copied' : 'Copy code'}
              </button>
              {copiedToken === COPY_FAILED && <p role="alert" className="text-sm">{COPY_FAILED}</p>}
            </div>
          </Dialog>
        )}

        {showCompetitionModal && (
          <Dialog title="New competition" onClose={() => setShowCompetitionModal(false)}>
            <form onSubmit={handleCreateCompetition} className="space-y-5">
              <Notice notice={form.error ? { type: 'error', text: form.error } : null} />
              <FormField id="competition-title" label="Name" required value={newCompetition.title} onChange={(e) => setNewCompetition({ ...newCompetition, title: e.target.value })} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
                <FormField id="competition-hosts" label="Run by" required value={newCompetition.hosts} onChange={(e) => setNewCompetition({ ...newCompetition, hosts: e.target.value })} />
                <FormField id="competition-reward" label="Reward" required value={newCompetition.reward} onChange={(e) => setNewCompetition({ ...newCompetition, reward: e.target.value })} />
                <FormField id="competition-venue" label="Place" required value={newCompetition.venue} onChange={(e) => setNewCompetition({ ...newCompetition, venue: e.target.value })} />
                <FormField id="competition-due" label="Closes, optional" type="date" min={toIsoDate(new Date())} value={newCompetition.due} onChange={(e) => setNewCompetition({ ...newCompetition, due: e.target.value })} />
              </div>
              <FormField id="competition-places" label="Places" type="number" min={1} value={newCompetition.maxParticipants} onChange={(e) => setNewCompetition({ ...newCompetition, maxParticipants: Number(e.target.value) })} />
              <TextAreaField id="competition-details" label="Details" required value={newCompetition.description} onChange={(e) => setNewCompetition({ ...newCompetition, description: e.target.value })} />
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowCompetitionModal(false)} className={secondaryButton}>
                  Cancel
                </button>
                <button type="submit" disabled={form.saving} className={primaryButton}>
                  {form.saving ? 'Publishing...' : 'Publish competition'}
                </button>
              </div>
            </form>
          </Dialog>
        )}

        {showEventModal && (
          <Dialog title="New event" onClose={() => setShowEventModal(false)}>
            <form onSubmit={handleCreateEvent} className="space-y-5">
              <Notice notice={form.error ? { type: 'error', text: form.error } : null} />
              <FormField id="event-title" label="Name" required value={newEvent.title} onChange={(e) => setNewEvent({ ...newEvent, title: e.target.value })} />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-4">
                <SelectField id="event-type" label="Type" value={newEvent.type} onChange={(e) => setNewEvent({ ...newEvent, type: e.target.value })}>
                  <option value="Campus Event">Campus event</option>
                  <option value="Social">Social</option>
                  <option value="Academic">Academic</option>
                  <option value="Guild">Guild</option>
                </SelectField>
                <FormField id="event-date" label="Date" type="date" required min={toIsoDate(new Date())} value={newEvent.date} onChange={(e) => setNewEvent({ ...newEvent, date: e.target.value })} />
                <FormField id="event-start" label="Start time, optional" type="time" value={newEvent.start_time} onChange={(e) => setNewEvent({ ...newEvent, start_time: e.target.value })} />
                <FormField id="event-capacity" label="Places, blank for no limit" type="number" min={1} value={newEvent.capacity} onChange={(e) => setNewEvent({ ...newEvent, capacity: e.target.value })} />
              </div>
              <FormField id="event-venue" label="Place" required value={newEvent.venue} onChange={(e) => setNewEvent({ ...newEvent, venue: e.target.value })} />
              <TextAreaField id="event-details" label="Details" required value={newEvent.description} onChange={(e) => setNewEvent({ ...newEvent, description: e.target.value })} />
              <div className="flex justify-end gap-3">
                <button type="button" onClick={() => setShowEventModal(false)} className={secondaryButton}>
                  Cancel
                </button>
                <button type="submit" disabled={form.saving} className={primaryButton}>
                  {form.saving ? 'Publishing...' : 'Publish event'}
                </button>
              </div>
            </form>
          </Dialog>
        )}

        {showPollModal && (
          <CreatePollDialog
            onClose={() => setShowPollModal(false)}
            onCreated={() => {
              setShowPollModal(false);
              setNotification({ type: 'success', text: 'The poll is published.' });
              loadData();
            }}
          />
        )}
      </div>
    </RoleGuard>
  );
}
