const { getPool } = require('../db');
const { getDashboardRecommendations } = require("./aiHub");
const { POST_COLUMNS, POST_SOURCE } = require('./communityPostQuery');
const { CAMPUS_TODAY_SQL } = require('../utils/campusTime');

const DEFAULT_NEWS_LIMIT = 5;
const DEFAULT_EVENTS_LIMIT = 8;
const DEFAULT_POLLS_LIMIT = 2;
const DEFAULT_REWARD_LIMIT = 5;
const DEFAULT_CALENDAR_LIMIT = 6;
const CLASS_CALENDAR_DAYS = 28;

const ensureArray = (v) => (Array.isArray(v) ? v : []);
const ensureString = (v, fb = '') => (typeof v === 'string' && v.trim() ? v.trim() : fb);
const ensureNumber = (v, fb = null) => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v))) return Number(v);
  return fb;
};
const toISOString = (value) => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'number') {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? '' : d.toISOString();
  }
  if (typeof value === 'string' && value.trim()) {
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? value.trim() : d.toISOString();
  }
  return '';
};
const toTimestamp = (value) => {
  const iso = toISOString(value);
  if (!iso) return null;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t;
};

const toDateOnly = (value) => {
  const ts = toTimestamp(value);
  if (!ts) return '';
  const d = new Date(ts);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

const toTimeOnly = (value) => {
  const ts = toTimestamp(value);
  if (!ts) return '';
  const d = new Date(ts);
  const hours = String(d.getHours()).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
};

async function fetchLatestNews(limit = DEFAULT_NEWS_LIMIT) {
  const { rows } = await getPool().query(
    `SELECT id, title, summary, body, link, image_url, COALESCE(published_at, created_at) AS published_at
       FROM campus_news
       ORDER BY COALESCE(published_at, created_at) DESC NULLS LAST, id DESC
       LIMIT $1`,
    [limit]
  );
  return rows;
}

const EVENT_COLUMNS = `
  e.id, e.type, e.title, e.description, e.venue AS location, TO_CHAR(e.date, 'YYYY-MM-DD') AS date, e.start_time,
  e.capacity, e.image_url, e.created_at,
  (SELECT COUNT(*)::INT FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
  EXISTS (SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = $1) AS is_going`;

async function fetchUpcomingEvents(userId, limit = DEFAULT_EVENTS_LIMIT) {
  const { rows } = await getPool().query(
    `SELECT ${EVENT_COLUMNS}
       FROM events e
      WHERE e.date >= ${CAMPUS_TODAY_SQL}
      ORDER BY e.date ASC, e.start_time ASC NULLS LAST, e.id ASC
      LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function fetchPublishedCommunityPosts(userId, limit = DEFAULT_EVENTS_LIMIT) {
  const { rows } = await getPool().query(
    `SELECT ${POST_COLUMNS}
       FROM ${POST_SOURCE}
      WHERE c.moderation_status = 'publish'
      ORDER BY COALESCE(c.upvotes, 0) DESC, c.created_at DESC, c.id DESC
      LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function fetchCalendarItems(limit = DEFAULT_CALENDAR_LIMIT) {
  const { rows } = await getPool().query(
    `SELECT id, title, start_time, category
       FROM calendar_items
       WHERE start_time >= NOW() - INTERVAL '1 day'
         AND start_time <= NOW() + INTERVAL '180 days'
       ORDER BY start_time ASC NULLS LAST, id ASC
       LIMIT $1`,
    [limit]
  );
  return rows;
}

async function fetchUserCalendarItems(userId, limit = DEFAULT_CALENDAR_LIMIT) {
  if (!userId) return [];
  const { rows } = await getPool().query(
    `SELECT id, title, date, time, category
       FROM user_calendar_items
       WHERE user_id = $1
         AND date >= (NOW() - INTERVAL '1 day')::DATE
         AND date <= (NOW() + INTERVAL '180 days')::DATE
       ORDER BY date ASC, time ASC NULLS LAST, id ASC
       LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function fetchEnrolledClasses(userId) {
  if (!userId) return [];
  const { rows } = await getPool().query(
    `SELECT TO_CHAR(day, 'YYYY-MM-DD') AS date,
            LEFT(c.start_time, 5) AS time,
            LEFT(c.end_time, 5) AS end_time,
            c.room,
            c.room || ', ' || c.building AS location,
            c.unit_code || ': ' || c.title AS title,
            'class' AS type,
            'Class' AS category
       FROM unit_enrolments e
       JOIN timetable_classes c ON c.unit_code = e.unit_code
       JOIN GENERATE_SERIES(${CAMPUS_TODAY_SQL}, ${CAMPUS_TODAY_SQL} + $2::INT, INTERVAL '1 day') AS day
         ON TO_CHAR(day, 'FMDay') = c.day_of_week
      WHERE e.user_id = $1
      ORDER BY day ASC, c.start_time ASC`,
    [userId, CLASS_CALENDAR_DAYS - 1]
  );
  return rows;
}

async function fetchStudyPodBookings(userId) {
  if (!userId) return [];
  const { rows } = await getPool().query(
    `SELECT id,
            TO_CHAR(reservation_date, 'YYYY-MM-DD') AS date,
            SPLIT_PART(time_slot, ' - ', 1) AS time,
            building AS location,
            'Study pod: ' || pod_name AS title,
            'event' AS type,
            'Study Space' AS category
       FROM study_pod_reservations
      WHERE user_id = $1 AND reservation_date >= ${CAMPUS_TODAY_SQL}
      ORDER BY reservation_date ASC, time_slot ASC`,
    [userId]
  );
  return rows;
}

async function fetchUserVotedPolls(userId, limit = DEFAULT_CALENDAR_LIMIT) {
  if (!userId) return [];
  const { rows } = await getPool().query(
    `SELECT DISTINCT p.id, p.title, p.expires_at
       FROM poll_votes v
       INNER JOIN polls p ON p.id = v.poll_id
      WHERE v.user_id = $1
        AND p.expires_at >= NOW() - INTERVAL '1 day'
        AND p.expires_at <= NOW() + INTERVAL '180 days'
      ORDER BY p.expires_at ASC NULLS LAST, p.id ASC
      LIMIT $2`,
    [userId, limit]
  );
  return rows;
}

async function fetchActivePolls(userId = null, pollIds = null) {
  const { rows } = await getPool().query(
    `SELECT p.id, p.title, p.description, p.is_active, p.expires_at, p.created_at,
            COALESCE((
              SELECT JSON_AGG(JSON_BUILD_OBJECT(
                       'id', o.id,
                       'name', o.label,
                       'vote_count', (SELECT COUNT(*) FROM poll_votes v WHERE v.option_id = o.id)
                     ) ORDER BY o.created_at ASC, o.id ASC)
                FROM poll_options o
               WHERE o.poll_id = p.id
            ), '[]'::JSON) AS options,
            (SELECT v.option_id FROM poll_votes v WHERE v.poll_id = p.id AND v.user_id = $1) AS user_voted_option_id
       FROM polls p
      WHERE p.is_active = TRUE
        AND (p.expires_at IS NULL OR p.expires_at > NOW() - INTERVAL '1 day')
        AND ($2::INT[] IS NULL OR p.id = ANY($2::INT[]))
      ORDER BY p.created_at DESC, p.id DESC`,
    [userId, pollIds]
  );
  return rows.map((poll) => ({ ...poll, user_has_vote: Boolean(poll.user_voted_option_id) }));
}

async function fetchCompetitions(userId = null) {
  const { rows } = await getPool().query(
    `SELECT c.id, c.hosts, c.title, c.reward, c.venue, c.max_participants, c.due, c.description,
            (SELECT p.participants FROM participation p
              WHERE p.competition_id = c.id ORDER BY p.id DESC LIMIT 1) AS participants,
            (SELECT r.points FROM reward r
              WHERE r.competition_id = c.id ORDER BY r.id DESC LIMIT 1) AS points,
            EXISTS (SELECT 1 FROM competition_registrations cr
              WHERE cr.competition_id = c.id AND cr.user_id = $1) AS is_registered
       FROM competition c
      ORDER BY COALESCE(c.due, NOW()) ASC NULLS LAST, c.id ASC`,
    [userId]
  );
  return rows.map(({ participants, points, is_registered: isUserRegistered, reward, ...competition }) => ({
    ...competition,
    rewardText: ensureString(reward),
    participation: { participants: participants ?? 0 },
    reward: { points: points ?? 0 },
    isUserRegistered
  }));
}

const normalizeCompetitions = (items) =>
  ensureArray(items).map((item, i) => {
    const dueIso = toISOString(item.due ?? item.due_date ?? item.deadline ?? item.ends_at ?? item.created_at ?? '');
    const rewardDetails =
      item.reward && typeof item.reward === 'object' && !Array.isArray(item.reward)
        ? item.reward
        : { points: ensureNumber(item.reward?.points, 0) || 0 };
    const rewardText = ensureString(item.rewardText ?? (typeof item.reward === 'string' ? item.reward : ''));
    return {
      ...item,
      id: String(item.id ?? `comp-${i + 1}`),
      title: ensureString(item.title, `Competition ${i + 1}`),
      hosts: ensureArray(item.hosts),
      venue: ensureString(item.venue),
      maxParticipants: ensureNumber(item.max_participants ?? item.maxParticipants, 0),
      due: dueIso,
      rewardText,
      description: ensureString(item.description),
      participation: item.participation || { participants: 0 },
      reward: rewardDetails,
      isUserRegistered: Boolean(item.isUserRegistered)
    };
  });

const normalizeNews = (items) =>
  ensureArray(items).map((item, i) => ({
    id: String(item.id ?? `news-${i + 1}`),
    title: ensureString(item.title, `Campus Update ${i + 1}`),
    desc: ensureString(item.summary ?? item.body ?? ''),
    author: ensureString(item.author ?? ''),
    publishedAt: toISOString(item.published_at ?? item.created_at ?? item.createdAt ?? ''),
    image_url: item.image_url ?? null,
    link: item.link ?? null
  }));

const normalizeEvents = (items) =>
  ensureArray(items).map((item, i) => ({
    id: Number(item.id) || item.id || i + 1,
    title: ensureString(item.title, `Event ${i + 1}`),
    author: ensureString(item.organizer ?? item.host ?? item.author ?? 'Murdoch Campus'),
    category: ensureString(item.category ?? item.type ?? 'Campus Event'),
    type: ensureString(item.type ?? item.category ?? 'Campus Event'),
    description: ensureString(item.description ?? ''), 
    content: ensureString(item.description ?? ''),
    date: ensureString(item.date),
    start_time: item.start_time ?? null,
    capacity: item.capacity ?? null,
    rsvp_count: ensureNumber(item.rsvp_count, 0),
    is_going: Boolean(item.is_going),
    venue: ensureString(item.location),
    location: ensureString(item.location),
    image_url: item.image_url ?? null
  }));

const normalizePolls = (items) =>
  ensureArray(items).map((p, i) => {
    const rawOptions = ensureArray(p.options);
    const totalVotes = rawOptions.reduce((s, o) => s + (Number(o.vote_count ?? o.voteCount) || 0), 0);
    const options = rawOptions.map((o, idx) => {
      const voteCount = Number(o.vote_count ?? o.voteCount) || 0;
      const percent = totalVotes > 0 ? Math.round((voteCount / totalVotes) * 100) : 0;
      return {
        id: Number(o.id) || idx + 1,
        optionId: Number(o.id) || idx + 1,
        name: ensureString(o.name ?? o.label ?? `Option ${idx + 1}`),
        voteCount,
        vote_count: voteCount,
        percent,
        percentage: percent
      };
    });
    return {
      id: Number(p.id) || i + 1,
      pollId: Number(p.id) || i + 1,
      title: ensureString(p.title ?? `Poll ${i + 1}`),
      description: ensureString(p.description ?? ''),
      deadline: toISOString(p.expires_at ?? p.created_at ?? ''),
      totalVotes,
      user_has_vote: Boolean(p.user_has_vote),
      userVotedOptionId: p.user_voted_option_id ?? null,
      user_voted_option_id: p.user_voted_option_id ?? null,
      options
    };
  });

function scoreTextAgainstInterests(text, tokenList) {
  if (!text || !tokenList.length) return 0;
  const lower = String(text).toLowerCase();
  let score = 0;
  for (const token of tokenList) {
    if (!token) continue;
    if (lower.includes(token)) {
      score += 6;
    } else {
      const subWords = token.split(/\s+/).filter(w => w.length > 2);
      for (const w of subWords) {
        if (lower.includes(w)) {
          score += 2;
        }
      }
    }
  }
  return score;
}

function rankItemsByInterests({ interestsText, events, news, posts, polls }) {
  if (!interestsText || typeof interestsText !== 'string' || !interestsText.trim()) {
    return null;
  }

  const rawTokens = interestsText
    .split(/[,;|]/)
    .map(t => t.trim().toLowerCase())
    .filter(Boolean);

  if (!rawTokens.length) return null;

  const expandedTokens = new Set(rawTokens);
  for (const t of rawTokens) {
    if (t.includes('ai') || t.includes('intelligence')) {
      ['ai', 'robot', 'robotics', 'machine learning', 'autonomous', 'agent'].forEach(k => expandedTokens.add(k));
    }
    if (t.includes('cyber') || t.includes('security')) {
      ['cyber', 'security', 'ctf', 'hack', 'hackathon', 'red-team', 'vulnerability'].forEach(k => expandedTokens.add(k));
    }
    if (t.includes('game') || t.includes('esport')) {
      ['game', 'gaming', 'esports', 'arcade', 'retro', 'play'].forEach(k => expandedTokens.add(k));
    }
    if (t.includes('guild') || t.includes('campus') || t.includes('social')) {
      ['guild', 'carnival', 'social', 'pizza', 'club'].forEach(k => expandedTokens.add(k));
    }
    if (t.includes('design') || t.includes('creative') || t.includes('art')) {
      ['design', 'creative', 'photography', 'art', 'camera', 'photo'].forEach(k => expandedTokens.add(k));
    }
  }
  const tokenList = Array.from(expandedTokens);

  const scoredEvents = ensureArray(events).map(e => {
    const text = `${e.title || ''} ${e.type || ''} ${e.category || ''} ${e.description || ''} ${e.venue || ''} ${e.location || ''}`;
    const score = scoreTextAgainstInterests(text, tokenList);
    return { item: e, score };
  });
  scoredEvents.sort((a, b) => b.score - a.score);

  const scoredPosts = ensureArray(posts).map(p => {
    const tagsStr = Array.isArray(p.tags) ? p.tags.join(' ') : (p.tags || '');
    const text = `${p.title || ''} ${p.category || ''} ${p.description || ''} ${p.content || ''} ${tagsStr}`;
    const score = scoreTextAgainstInterests(text, tokenList);
    return { item: p, score };
  });

  scoredPosts.sort((a, b) => {
    const scoreDiff = b.score - a.score;
    if (Math.abs(scoreDiff) > 4) return scoreDiff;
    const tsA = new Date(a.item.created_at || 0).getTime();
    const tsB = new Date(b.item.created_at || 0).getTime();
    return tsB - tsA;
  });

  const scoredPolls = ensureArray(polls).map(p => {
    const optsStr = ensureArray(p.options).map(o => o.name || o.label || '').join(' ');
    const text = `${p.title || ''} ${p.description || ''} ${optsStr}`;
    const score = scoreTextAgainstInterests(text, tokenList);
    return { item: p, score };
  });
  scoredPolls.sort((a, b) => b.score - a.score);

  const scoredNews = ensureArray(news).map(n => {
    const text = `${n.title || ''} ${n.summary || ''} ${n.body || ''}`;
    const score = scoreTextAgainstInterests(text, tokenList);
    return { item: n, score };
  });
  scoredNews.sort((a, b) => b.score - a.score);

  return {
    events: scoredEvents.map(s => s.item),
    posts: scoredPosts.map(s => s.item),
    polls: scoredPolls.map(s => s.item),
    news: scoredNews.map(s => s.item),
  };
}

const normalizeCalendarEntries = (
  publicItems,
  userItems,
  competitions,
  polls,
  votedPolls,
  limit = DEFAULT_CALENDAR_LIMIT,
  userId = null
) => {
  const normalizedPublic = ensureArray(publicItems)
    .map((item, i) => {
      const startIso = toISOString(item.start_time);
      return {
        date: toDateOnly(startIso),
        title: ensureString(item.title, `Event ${i + 1}`),
        time: toTimeOnly(startIso),
        type: ensureString(item.category ?? 'event').toLowerCase(),
        category: ensureString(item.category ?? 'event')
      };
    })
    .filter((item) => item.date);

  const normalizedUser = ensureArray(userItems)
    .map((item, i) => ({
      id: item.id,
      date: toDateOnly(item.date),
      title: ensureString(item.title, `Event ${i + 1}`),
      time: ensureString(item.time ?? ''),
      type: ensureString(item.category ?? 'personal').toLowerCase(),
      category: ensureString(item.category ?? 'personal'),
      is_personal: true,
      can_edit: true
    }))
    .filter((item) => item.date);

  const participationLookup = ensureArray(competitions).reduce((acc, comp) => {
    const compId = ensureNumber(comp.id ?? comp.competition_id, null);
    if (compId && comp.isUserRegistered) {
      acc[compId] = true;
    }
    return acc;
  }, {});

  const normalizedCompetitions = ensureArray(competitions)
    .filter((item) => {
      const compId = ensureNumber(item.id ?? item.competition_id, null);
      return Boolean(compId && participationLookup[compId]);
    })
    .map((item, i) => {
      const dueIso = toISOString(item.due ?? item.due_date ?? item.deadline ?? item.ends_at ?? item.created_at ?? '');
      const date = toDateOnly(dueIso);
      return {
        date,
        title: ensureString(item.title, `Competition ${i + 1}`),
        time: toTimeOnly(dueIso),
        type: 'competition',
        category: 'competition'
      };
    })
    .filter((item) => item.date);

  const normalizedPolls = ensureArray(votedPolls)
    .filter((poll) => userId && ensureNumber(poll.id ?? poll.poll_id, null))
    .map((poll, i) => {
      const deadlineIso = toISOString(poll.expires_at ?? poll.deadline ?? poll.created_at ?? '');
      const date = toDateOnly(deadlineIso);
      return {
        date,
        title: ensureString(poll.title, `Poll ${i + 1}`),
        time: toTimeOnly(deadlineIso),
        type: 'poll',
        category: 'poll'
      };
    })
    .filter((item) => item.date);

  const combined = [...normalizedUser, ...normalizedPublic, ...normalizedCompetitions, ...normalizedPolls];
  const normalized = combined
    .map((item) => ({ ...item, type: ensureString(item.type || 'event').toLowerCase() }))
    .filter((item) => item.date);

  normalized.sort((a, b) => {
    const tsA = toTimestamp(a.time ? `${a.date}T${a.time}Z` : a.date) || 0;
    const tsB = toTimestamp(b.time ? `${b.date}T${b.time}Z` : b.date) || 0;
    return tsA - tsB;
  });

  return normalized.slice(0, limit);
};

async function getDashboardData(options = {}) {
  const { userId = null, limits = {} } = options;
  const calendarLimit = ensureNumber(limits?.calendarLimit, DEFAULT_CALENDAR_LIMIT);

  let [
    news,
    events,
    posts,
    polls,
    competitions,
    calendarItems,
    userCalendarItems,
    enrolledClasses,
    studyPodBookings,
    votedPolls,
    { interestsText: userInterestsText, suggestion }
  ] = await Promise.all([
    fetchLatestNews(),
    fetchUpcomingEvents(userId),
    fetchPublishedCommunityPosts(userId),
    fetchActivePolls(userId),
    fetchCompetitions(userId),
    fetchCalendarItems(calendarLimit),
    fetchUserCalendarItems(userId, calendarLimit),
    fetchEnrolledClasses(userId),
    fetchStudyPodBookings(userId),
    fetchUserVotedPolls(userId, calendarLimit),
    fetchInterestsAndSuggestion(userId)
  ]);

  let personalizedOverrides = null;

  if (userInterestsText) {
    if (!suggestion?.isFresh) refreshSuggestionsInBackground(userId, userInterestsText);
    try {
      personalizedOverrides = suggestion
        ? await hydrateSuggestionsFromDb(suggestion, userId)
        : rankItemsByInterests({ interestsText: userInterestsText, events, news, posts, polls });
    } catch (err) {
      console.warn('[Dashboard] Failed to apply suggestions:', err.message);
    }
  }

  if (personalizedOverrides) {
    if (personalizedOverrides.events && personalizedOverrides.events.length) {
      const overrideIds = new Set(personalizedOverrides.events.map((e) => Number(e.id)));
      const freshEvents = events.filter((e) => !overrideIds.has(Number(e.id)));
      events = [...freshEvents, ...personalizedOverrides.events];
    }
    
    if (personalizedOverrides.news && personalizedOverrides.news.length) {
      news = personalizedOverrides.news;
    }
    
    if (personalizedOverrides.posts && personalizedOverrides.posts.length) {
      posts = personalizedOverrides.posts;
    }
    if (personalizedOverrides.polls && personalizedOverrides.polls.length) {
      const overridePollIds = new Set(personalizedOverrides.polls.map((p) => Number(p.id)));
      const freshPolls = polls.filter((p) => !overridePollIds.has(Number(p.id)));
      polls = [...freshPolls, ...personalizedOverrides.polls];
    }
  }

  const normalizedCompetitions = normalizeCompetitions(competitions);

  return {
    news: normalizeNews(news),
    events: normalizeEvents(events),
    polls: normalizePolls(polls),
    posts: ensureArray(posts).map((p) => ({
      id: p.id,
      title: p.title,
      description: p.description || p.content || '',
      category: p.category || 'General',
      created_at: toISOString(p.created_at),
      tags: p.tags,
      author_id: p.author_id,
      author_name: p.author_name || 'Student',
      author_role: p.author_role || 'Student',
      image_url: p.image_url || null,
      upvotes: ensureNumber(p.upvotes ?? p.likes_count, 0),
      likes_count: ensureNumber(p.likes_count ?? p.upvotes, 0),
      comments_count: ensureNumber(p.comments_count, 0),
      has_upvoted: Boolean(p.has_upvoted)
    })),
    competitions: normalizedCompetitions,
    interests: userInterestsText ? userInterestsText.split(',').map((s) => s.trim()).filter(Boolean) : [],
    interestsText: userInterestsText,
    calendar: [...enrolledClasses, ...studyPodBookings, ...normalizeCalendarEntries(
      calendarItems,
      userCalendarItems,
      normalizedCompetitions,
      polls,
      votedPolls,
      calendarLimit,
      userId
    )].sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    generatedAt: new Date().toISOString()
  };
}

async function fetchInterestsAndSuggestion(userId) {
  if (!userId) return { interestsText: '', suggestion: null };
  const { rows } = await getPool().query(
    `SELECT TRIM(COALESCE(u.interests_text, '')) AS interests_text, s.headline, s.posts, s.polls,
            s.created_at > NOW() - INTERVAL '10 minutes' AS is_fresh
       FROM users u
       LEFT JOIN LATERAL (
         SELECT headline, posts, polls, created_at FROM rec_suggestion_cache
          WHERE user_id = u.id ORDER BY created_at DESC LIMIT 1
       ) s ON TRUE
      WHERE u.id = $1`,
    [userId]
  );
  const row = rows[0];
  if (!row) return { interestsText: '', suggestion: null };
  const { headline, posts, polls, is_fresh: isFresh } = row;
  return { interestsText: row.interests_text, suggestion: headline ? { headline, posts, polls, isFresh } : null };
}

async function refreshSuggestions(userId, interestsText) {
  const result = await getDashboardRecommendations({
    userId,
    kHeadline: DEFAULT_NEWS_LIMIT + DEFAULT_EVENTS_LIMIT,
    kPosts: DEFAULT_EVENTS_LIMIT,
    kPolls: DEFAULT_POLLS_LIMIT,
    useCache: false
  });
  if (!result?.headline && !result?.posts && !result?.polls) return;

  await getPool().query(
    `WITH saved AS (
       INSERT INTO rec_suggestion_cache (user_id, headline, posts, polls, competitions)
       SELECT id, $3::JSONB, $4::JSONB, $5::JSONB, $6::JSONB
         FROM users
        WHERE id = $1 AND TRIM(interests_text) = TRIM($2)
       RETURNING suggestion_id
     )
     DELETE FROM rec_suggestion_cache WHERE user_id = $1 AND EXISTS (SELECT 1 FROM saved)`,
    [
      userId,
      interestsText,
      ...[result.headline, result.posts, result.polls, result.competitions].map((list) => JSON.stringify(list || []))
    ]
  );
}

const refreshesInFlight = new Set();

function refreshSuggestionsInBackground(userId, interestsText) {
  if (refreshesInFlight.has(userId)) return;
  refreshesInFlight.add(userId);
  refreshSuggestions(userId, interestsText)
    .catch((err) => console.warn('[Dashboard] AI suggestions not refreshed:', err.message))
    .finally(() => refreshesInFlight.delete(userId));
}

async function hydrateSuggestionsFromDb(payload, userId) {
  const pool = getPool();
  const headline = payload?.headline || [];
  const postsJson = payload?.posts || [];
  const pollsJson = payload?.polls || [];

  const eventIds = [
    ...new Set(
      headline
        .filter((it) => it.content_type === "event" && it.event_id)
        .map((it) => Number(it.event_id))
    ),
  ];
  const newsIds = [
    ...new Set(
      headline
        .filter((it) => it.content_type === "news" && it.news_id)
        .map((it) => Number(it.news_id))
    ),
  ];
  const postIds = [
    ...new Set(
      postsJson
        .filter((it) => it.post_id)
        .map((it) => Number(it.post_id))
    ),
  ];
  const pollIds = [
    ...new Set(
      pollsJson
        .filter((it) => it.poll_id)
        .map((it) => Number(it.poll_id))
    ),
  ];

  const [eventRows, newsRows, postRows, polls] = await Promise.all([
    eventIds.length
      ? pool.query(
          `SELECT ${EVENT_COLUMNS} FROM events e WHERE e.id = ANY($2::int[]) AND e.date >= ${CAMPUS_TODAY_SQL}`,
          [userId, eventIds]
        )
      : { rows: [] },
    newsIds.length
      ? pool.query(
          "SELECT * FROM campus_news WHERE id = ANY($1::int[])",
          [newsIds]
        )
      : { rows: [] },
    postIds.length
      ? pool.query(
          `SELECT ${POST_COLUMNS} FROM ${POST_SOURCE}
            WHERE c.id = ANY($2::int[]) AND c.moderation_status = 'publish'`,
          [userId, postIds]
        )
      : { rows: [] },
    pollIds.length ? fetchActivePolls(userId, pollIds) : []
  ]);

  const eventsById = new Map(eventRows.rows.map((r) => [Number(r.id), r]));
  const newsById = new Map(newsRows.rows.map((r) => [Number(r.id), r]));
  const postsById = new Map(postRows.rows.map((r) => [Number(r.id), r]));
  const pollsById = new Map(polls.map((r) => [Number(r.id), r]));

  const orderedEvents = eventIds.map((id) => eventsById.get(id)).filter(Boolean);
  const orderedNews = newsIds.map((id) => newsById.get(id)).filter(Boolean);
  const orderedPosts = postIds.map((id) => postsById.get(id)).filter(Boolean);
  
  const orderedPolls = pollIds.map((id) => pollsById.get(id)).filter(Boolean);

  return {
    events: orderedEvents,
    news: orderedNews,
    posts: orderedPosts,
    polls: orderedPolls,
  };
}

module.exports = { 
  getDashboardData,
  refreshSuggestions
};