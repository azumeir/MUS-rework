const express = require('express');

const { getPool } = require('../db');
const { readUserIdFromRequest, requireStaff } = require('../utils/auth');
const { embedContent } = require('../services/aiHub');
const { refreshAllUserCaches } = require('../services/cacheRefresher');

const router = express.Router();

const toPositiveInt = (value) => {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
};

const mapOptionRow = (option, fallbackPollId) => {
  const pollId = Number(option.poll_id) || fallbackPollId;
  const optionId = Number(option.id);

  return {
    id: Number.isInteger(optionId) ? optionId : option.id,
    poll_id: pollId,
    label: option.label,
    created_at: option.created_at,
    vote_count: Number(option.vote_count) || 0,
    name: option.label
  };
};

const loadPollWithOptions = async (pollId) => {
  const { rows: pollRows } = await getPool().query(
    `SELECT id, title, description, is_active, expires_at, created_at
       FROM polls
       WHERE id = $1`,
    [pollId]
  );

  if (pollRows.length === 0) {
    return null;
  }

  const poll = pollRows[0];

  const { rows: optionRows } = await getPool().query(
    `SELECT
         o.id,
         o.poll_id,
         o.label,
         o.created_at,
         COUNT(v.id)::INT AS vote_count
       FROM poll_options o
       LEFT JOIN poll_votes v ON v.option_id = o.id
       WHERE o.poll_id = $1
       GROUP BY o.id
       ORDER BY o.created_at ASC, o.id ASC`,
    [pollId]
  );

  const options = optionRows.map((option) => mapOptionRow(option, pollId));

  return {
    ...poll,
    id: Number(poll.id) || poll.id,
    options
  };
};

const normalizeOptionLabels = (options) => {
  if (!Array.isArray(options)) {
    return { error: 'Options must be provided as an array.' };
  }

  if (options.length < 2 || options.length > 10) {
    return { error: 'Polls must include between 2 and 10 options.' };
  }

  const seen = new Set();
  const normalized = [];

  for (const rawOption of options) {
    if (rawOption === undefined || rawOption === null) {
      return { error: 'Poll options cannot be empty.' };
    }

    const label = String(rawOption).trim();
    if (!label) {
      return { error: 'Poll options cannot be blank.' };
    }

    const key = label.toLowerCase();
    if (seen.has(key)) {
      return { error: 'Poll options must be unique.' };
    }
    seen.add(key);
    normalized.push(label);
  }

  return { value: normalized };
};

const parseExpiresAt = (rawValue) => {
  if (!rawValue && rawValue !== 0) {
    return null;
  }

  if (rawValue instanceof Date) {
    return Number.isNaN(rawValue.valueOf()) ? null : rawValue;
  }

  if (typeof rawValue === 'number' && Number.isFinite(rawValue)) {
    const fromNumber = new Date(rawValue);
    return Number.isNaN(fromNumber.valueOf()) ? null : fromNumber;
  }

  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return null;
    }

    const dateOnlyMatch = /^\d{4}-\d{2}-\d{2}$/.test(trimmed);
    const isoCandidate = dateOnlyMatch ? `${trimmed}T23:59:59` : trimmed;
    const parsed = new Date(isoCandidate);
    return Number.isNaN(parsed.valueOf()) ? null : parsed;
  }

  return null;
};

const normalizeBoolean = (value, fallback = false) => {
  if (typeof value === 'boolean') {
    return value;
  }

  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') {
      return true;
    }
    if (normalized === 'false' || normalized === '0' || normalized === 'no') {
      return false;
    }
  }

  if (typeof value === 'number') {
    if (value === 1) {
      return true;
    }
    if (value === 0) {
      return false;
    }
  }

  return fallback;
};

const readPollPayload = (body = {}) => {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  const descriptionSource =
    typeof body.description === 'string'
      ? body.description
      : typeof body.question === 'string'
        ? body.question
        : '';
  const description = descriptionSource.trim();

  const { value: optionLabels, error: optionsError } = normalizeOptionLabels(body.options);
  if (!title) {
    return { error: 'Poll title is required.' };
  }
  if (title.length > 200 || description.length > 1000) {
    return { error: 'Keep the question under 200 characters and the details under 1000.' };
  }

  if (optionsError) {
    return { error: optionsError };
  }

  let expiresAt = parseExpiresAt(body.expiresAt ?? body.expires_at);
  if (!expiresAt) {
    // Default to 14 days active duration if not provided
    expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);
  }
  const isActive = normalizeBoolean(body.isActive ?? body.is_active, true);

  return {
    value: {
      title,
      description,
      optionLabels,
      expiresAt,
      isActive
    }
  };
};

const parseIncludeInactive = (value) => {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (['1', 'true', 'yes', 'all'].includes(normalized)) {
      return true;
    }
    if (['0', 'false', 'no', 'active'].includes(normalized)) {
      return false;
    }
  }

  if (typeof value === 'number') {
    return value !== 0;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  return false;
};

const loadPollsWithOptions = async ({ includeInactive = false } = {}) => {
  const condition = includeInactive
    ? 'TRUE'
    : 'is_active = TRUE AND (expires_at IS NULL OR expires_at > NOW())';

  const { rows: polls } = await getPool().query(
    `SELECT id, title, description, is_active, expires_at, created_at
       FROM polls
       WHERE ${condition}
       ORDER BY created_at DESC, id DESC`
  );

  if (polls.length === 0) {
    return [];
  }

  const pollIds = polls.map((poll) => poll.id);
  const { rows: options } = await getPool().query(
    `SELECT
         o.id,
         o.poll_id,
         o.label,
         o.created_at,
         COUNT(v.id)::INT AS vote_count
       FROM poll_options o
       LEFT JOIN poll_votes v ON v.option_id = o.id
       WHERE o.poll_id = ANY($1::INT[])
       GROUP BY o.id
       ORDER BY o.created_at ASC, o.id ASC`,
    [pollIds]
  );

  const optionsByPoll = options.reduce((acc, option) => {
    const pollId = option.poll_id;
    if (!acc[pollId]) {
      acc[pollId] = [];
    }

    acc[pollId].push(mapOptionRow(option, pollId));

    return acc;
  }, {});

  return polls.map((poll) => ({
    ...poll,
    id: Number(poll.id) || poll.id,
    options: optionsByPoll[poll.id] || []
  }));
};

router.get('/', async (req, res) => {
  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  const includeInactive = parseIncludeInactive(req.query?.includeInactive ?? req.query?.include_inactive);

  try {
    const polls = await loadPollsWithOptions({ includeInactive });
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    return res.json({ polls });
  } catch (error) {
    console.error('[Polls] Failed to load polls:', error);
    return res.status(500).json({ message: 'Unable to load polls right now.' });
  }
});

router.post('/', requireStaff, async (req, res) => {
  let pollId = null;
  if (req.body?.id !== undefined && req.body.id !== null) {
    pollId = toPositiveInt(req.body.id);
    if (!pollId) return res.status(400).json({ message: 'Invalid poll ID.' });
  }

  try {
    const { value: payload, error } = readPollPayload(req.body);
    if (error) {
      return res.status(400).json({ message: error });
    }

    const client = await getPool().connect();
    try {
      await client.query('BEGIN');

      if (!pollId) {
        const pollInsert = await client.query(
          `INSERT INTO polls (title, description, is_active, expires_at)
             VALUES ($1, $2, $3, $4)
             RETURNING id`,
          [payload.title, payload.description, payload.isActive, payload.expiresAt]
        );
        pollId = pollInsert.rows[0]?.id;
        if (!pollId) throw new Error('Failed to determine new poll id.');
      } else {
        const updated = await client.query(
          `UPDATE polls
             SET title = $1,
                 description = $2,
                 is_active = $3,
                 expires_at = $4
           WHERE id = $5`,
          [payload.title, payload.description, payload.isActive, payload.expiresAt, pollId]
        );
        if (updated.rowCount === 0) {
          await client.query('ROLLBACK');
          return res.status(404).json({ message: 'Poll not found.' });
        }

        await client.query(`DELETE FROM poll_options WHERE poll_id = $1`, [pollId]);
      }

      const optionValues = payload.optionLabels.map((label, index) => `($1, $${index + 2})`).join(', ');
      await client.query({
        text: `INSERT INTO poll_options (poll_id, label) VALUES ${optionValues}`,
        values: [pollId, ...payload.optionLabels]
      });

      await client.query('COMMIT');
      getPool().query('DELETE FROM rec_suggestion_cache').catch(() => {});

      const optionsText = payload.optionLabels.join(' ');
      const textToEmbed = `${payload.title} ${payload.description} ${optionsText}`;
      embedContent({
        type: 'poll',
        id: pollId,
        text: textToEmbed
      }).then(() => {
          console.log("[Polls] Triggering background cache refresh for new poll...");
          refreshAllUserCaches();
      }).catch(err => console.error(`[Polls] Failed to embed poll ${pollId}:`, err.message));

      const poll = await loadPollWithOptions(pollId);
      return res.status(201).json({ poll });
    } catch (error) {
      await client.query('ROLLBACK');
      console.error('[Polls] Failed to create/update poll:', error);
      return res.status(500).json({ message: 'Unable to create or update poll at this time.' });
    } finally {
      client.release();
    }
  } catch (error) {
    console.error('[Polls] Error while handling poll create/update:', error);
    return res.status(500).json({ message: 'Unable to create or update poll at this time.' });
  }
});

router.post('/:pollId/vote', async (req, res) => {
  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  const pollId = toPositiveInt(req.params.pollId);
  if (!pollId) {
    return res.status(400).json({ message: 'A valid pollId must be provided.' });
  }

  const optionId = toPositiveInt(req.body?.optionId ?? req.body?.option_id);
  if (!optionId) {
    return res.status(400).json({ message: 'A valid optionId must be provided.' });
  }

  try {
    const poll = await loadPollWithOptions(pollId);
    if (!poll) {
      return res.status(404).json({ message: 'Poll not found.' });
    }

    const now = new Date();
    const expiresAt = parseExpiresAt(poll.expires_at);

    const isExpired = expiresAt && !Number.isNaN(expiresAt.valueOf()) && expiresAt <= now;
    if (!poll.is_active || isExpired) {
      return res.status(400).json({ message: 'This poll is no longer accepting votes.' });
    }

    const option = poll.options.find((item) => Number(item.id) === optionId);
    if (!option) {
      return res.status(400).json({ message: 'The selected option does not belong to this poll.' });
    }

    const client = await getPool().connect();
    let retracted = false;
    try {
      await client.query('BEGIN');

      const { rows: existingVote } = await client.query(
        `SELECT id, option_id FROM poll_votes WHERE poll_id = $1 AND user_id = $2`,
        [pollId, userId]
      );

      const isSameOption = existingVote.length > 0 && Number(existingVote[0].option_id) === Number(optionId);
      const isRetractRequested = Boolean(req.body?.retract || req.body?.unvote);

      if (isSameOption || isRetractRequested) {
        // User clicked the option they already voted for -> Retract / take back vote!
        await client.query(
          `DELETE FROM poll_votes WHERE poll_id = $1 AND user_id = $2`,
          [pollId, userId]
        );
        retracted = true;
      } else {
        await client.query(
          `INSERT INTO poll_votes (poll_id, option_id, user_id)
            VALUES ($1, $2, $3)
            ON CONFLICT ON CONSTRAINT poll_votes_unique_user_poll_idx
            DO UPDATE SET option_id = EXCLUDED.option_id`,
          [pollId, optionId, userId]
        );
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const refreshedPoll = await loadPollWithOptions(pollId);
    return res.json({ 
      poll: refreshedPoll, 
      retracted, 
      userVotedOptionId: retracted ? null : optionId,
      success: true 
    });
  } catch (error) {
    console.error('[Polls] Failed to record poll vote:', error);
    return res.status(500).json({ message: 'Unable to record vote at this time.' });
  }
});

router.delete('/:pollId/vote', async (req, res) => {
  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required.' });
  }

  const pollId = toPositiveInt(req.params.pollId);
  if (!pollId) {
    return res.status(400).json({ message: 'A valid pollId must be provided.' });
  }

  try {
    const client = await getPool().connect();
    try {
      await client.query('BEGIN');
      await client.query(
        `DELETE FROM poll_votes WHERE poll_id = $1 AND user_id = $2`,
        [pollId, userId]
      );
      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }

    const refreshedPoll = await loadPollWithOptions(pollId);
    return res.json({ 
      poll: refreshedPoll, 
      retracted: true, 
      userVotedOptionId: null, 
      success: true 
    });
  } catch (error) {
    console.error('[Polls] Failed to retract poll vote:', error);
    return res.status(500).json({ message: 'Unable to retract vote at this time.' });
  }
});

router.delete('/:id', requireStaff, async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!id) return res.status(400).json({ error: 'Invalid ID' });

  try {
    const pool = getPool();
    const { rowCount } = await pool.query('DELETE FROM polls WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ message: 'Poll not found.' });
    refreshAllUserCaches();

    res.status(200).json({ success: true });
  } catch (err) {
    console.error('[Polls] Failed to delete poll:', err);
    res.status(500).json({ error: 'Failed to delete poll' });
  }
});

module.exports = router;
