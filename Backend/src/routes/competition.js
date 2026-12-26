const crypto = require('crypto');
const express = require('express');
const multer = require('multer');

const { getPool } = require('../db');
const { optionalAuth, requireAuth, requireStaff } = require('../utils/auth');
const { CAMPUS_TODAY_SQL, campusDay, isCalendarDate } = require('../utils/campusTime');
const { recordActivity, withTransaction, RequestError, sendError } = require('../services/activity');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(null, /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype))
});

const DEFAULT_REWARD_POINTS = 100;
const DEFAULT_MAX_PARTICIPANTS = 50;

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const createToken = (prefix, competitionId) =>
  `${prefix}-${competitionId}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;

const loadCompetitions = async (user, id = null) => {
  const { rows } = await getPool().query(
    `SELECT c.id, c.hosts, c.title, c.reward, c.venue, c.max_participants, c.description, c.banner_url,
            TO_CHAR(c.due, 'YYYY-MM-DD') AS due,
            (c.due IS NULL OR c.due::DATE >= ${CAMPUS_TODAY_SQL}) AS "isOpen",
            (SELECT COUNT(DISTINCT cr.user_id)::INT FROM competition_registrations cr
              WHERE cr.competition_id = c.id) AS "participantsCount",
            EXISTS (SELECT 1 FROM competition_registrations cr
              WHERE cr.competition_id = c.id AND cr.user_id = $1) AS "isRegistered",
            (SELECT p.participants_token FROM participation p
              WHERE p.competition_id = c.id ORDER BY p.id DESC LIMIT 1) AS "participationToken",
            r.rewardToken AS "rewardToken",
            COALESCE(r.points, 0) AS "rewardPoints"
       FROM competition c
       LEFT JOIN LATERAL (
         SELECT rewardToken, points FROM reward WHERE competition_id = c.id ORDER BY id DESC LIMIT 1
       ) r ON TRUE
      WHERE $2::INT IS NULL OR c.id = $2::INT
      ORDER BY c.id DESC`,
    [user?.id ?? null, id]
  );

  if (user?.isStaff) return rows;
  return rows.map(({ participationToken, rewardToken, ...competition }) => competition);
};

const readPayload = (body = {}) => {
  let data = body;
  if (body.data !== undefined) {
    try {
      data = typeof body.data === 'string' ? JSON.parse(body.data) : body.data;
    } catch {
      throw new RequestError(400, 'Competition details are not valid JSON.');
    }
  }

  const text = (value) => String(value ?? '').trim();
  const title = text(data.title);
  const description = text(data.description);
  const venue = text(data.venue);
  if (!title || !description || !venue) {
    throw new RequestError(400, 'Title, description and venue are required.');
  }

  const due = text(data.due) || null;
  if (due && !isCalendarDate(due)) {
    throw new RequestError(400, 'The due date must be a valid date.');
  }

  const maxParticipants = Number(data.maxParticipants ?? data.max_participants ?? DEFAULT_MAX_PARTICIPANTS);
  if (!Number.isInteger(maxParticipants) || maxParticipants < 1) {
    throw new RequestError(400, 'Maximum participants must be a whole number of at least 1.');
  }

  const reward = text(data.reward);
  const pointsMatch = reward.match(/(\d[\d,]*)\s*(?:reward\s+)?(?:points|pts)/i) || reward.match(/^(\d+)$/);
  const points = pointsMatch ? Math.min(Number(pointsMatch[1].replace(/,/g, '')), 10000) : DEFAULT_REWARD_POINTS;

  const hosts = (Array.isArray(data.hosts) ? data.hosts : text(data.hosts).split(','))
    .map(text)
    .filter(Boolean);

  return { id: data.id, title, description, venue, due, maxParticipants, reward, points, hosts };
};

router.get('/', optionalAuth, async (req, res) => {
  try {
    return res.json({ success: true, competitions: await loadCompetitions(req.user) });
  } catch (error) {
    return sendError(res, error, 'Unable to load competitions.');
  }
});

router.get('/:id', optionalAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Invalid competition ID.' });

  try {
    const [competition] = await loadCompetitions(req.user, id);
    if (!competition) return res.status(404).json({ message: 'Competition not found.' });
    return res.json({ success: true, competition });
  } catch (error) {
    return sendError(res, error, 'Unable to load this competition.');
  }
});

router.post('/', requireStaff, upload.single('banner'), async (req, res) => {
  try {
    const data = readPayload(req.body);
    const isUpdate = data.id !== undefined && data.id !== null;
    if (!isUpdate && data.due && data.due < campusDay()) throw new RequestError(400, 'The closing date has already passed.');
    const updateId = isUpdate ? parseId(data.id) : null;
    if (isUpdate && !updateId) throw new RequestError(400, 'Invalid competition ID.');

    const id = await withTransaction(getPool(), async (client) => {
      const values = [
        data.hosts, data.title, data.reward, data.venue, data.maxParticipants, data.due, data.description,
        req.file?.buffer ?? null
      ];

      if (updateId) {
        const updated = await client.query(
          `UPDATE competition
              SET hosts = $1, title = $2, reward = $3, venue = $4, max_participants = $5, due = $6,
                  description = $7, banner = COALESCE($8, banner)
            WHERE id = $9
            RETURNING id`,
          [...values, updateId]
        );
        if (updated.rowCount === 0) throw new RequestError(404, 'Competition not found.');
        await client.query('UPDATE reward SET points = $1 WHERE competition_id = $2', [data.points, updateId]);
        return updateId;
      }

      const inserted = await client.query(
        `INSERT INTO competition (hosts, title, reward, venue, max_participants, due, description, banner)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id`,
        values
      );
      const newId = inserted.rows[0].id;
      await client.query('INSERT INTO participation (competition_id, participants_token) VALUES ($1, $2)', [
        newId, createToken('COMP', newId)
      ]);
      await client.query('INSERT INTO reward (competition_id, rewardToken, points) VALUES ($1, $2, $3)', [
        newId, createToken('REWD', newId), data.points
      ]);
      return newId;
    });

    const [competition] = await loadCompetitions(req.user, id);
    return res.status(updateId ? 200 : 201).json({
      success: true,
      id,
      competition,
      message: updateId ? 'Competition updated.' : 'Competition created.'
    });
  } catch (error) {
    return sendError(res, error, 'Unable to save the competition.');
  }
});

router.delete('/:id', requireStaff, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Invalid competition ID.' });

  try {
    const { rowCount } = await getPool().query('DELETE FROM competition WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ message: 'Competition not found.' });
    return res.json({ success: true });
  } catch (error) {
    return sendError(res, error, 'Unable to delete the competition.');
  }
});

router.post('/register', requireAuth, async (req, res) => {
  const token = String(req.body?.token || '').trim();
  const requestedId = parseId(req.body?.competitionId);
  if (!token && !requestedId) {
    return res.status(400).json({ message: 'A competition or join code is required.' });
  }

  try {
    const result = await withTransaction(getPool(), async (client) => {
      let competitionId = requestedId;
      if (token) {
        const match = await client.query(
          'SELECT competition_id FROM participation WHERE LOWER(participants_token) = LOWER($1)',
          [token]
        );
        if (match.rowCount === 0) throw new RequestError(404, 'That join code was not recognised.');
        competitionId = match.rows[0].competition_id;
      }

      const { rows } = await client.query(
        `SELECT id, title, max_participants, (due IS NULL OR due::DATE >= ${CAMPUS_TODAY_SQL}) AS is_open
           FROM competition
          WHERE id = $1
          FOR UPDATE`,
        [competitionId]
      );
      const competition = rows[0];
      if (!competition) throw new RequestError(404, 'Competition not found.');

      const registrations = await client.query(
        `SELECT COUNT(DISTINCT user_id)::INT AS total, COALESCE(BOOL_OR(user_id = $2), FALSE) AS registered
           FROM competition_registrations
          WHERE competition_id = $1`,
        [competition.id, req.user.id]
      );
      const { total, registered } = registrations.rows[0];
      if (registered) return { competition, alreadyRegistered: true, participantsCount: total };
      if (!competition.is_open) throw new RequestError(409, `Registration for ${competition.title} has closed.`);
      if (competition.max_participants && total >= competition.max_participants) {
        throw new RequestError(409, `${competition.title} is full.`);
      }

      await client.query('INSERT INTO competition_registrations (competition_id, user_id) VALUES ($1, $2)', [
        competition.id, req.user.id
      ]);
      await client.query('UPDATE participation SET participants = $2 WHERE competition_id = $1', [
        competition.id, total + 1
      ]);
      await recordActivity(client, req.user.id, competition.title, 'Registered for competition');
      return { competition, alreadyRegistered: false, participantsCount: total + 1 };
    });

    const { title, id } = result.competition;
    return res.json({
      success: true,
      alreadyRegistered: result.alreadyRegistered,
      participantsCount: result.participantsCount,
      competition: { id, title },
      message: result.alreadyRegistered ? `You are already registered for ${title}.` : `You are registered for ${title}.`
    });
  } catch (error) {
    return sendError(res, error, 'Unable to register for this competition.');
  }
});

module.exports = router;
