const express = require('express');
const multer = require('multer');

const { getPool } = require('../db');
const { optionalAuth, requireAuth, requireStaff } = require('../utils/auth');
const { CAMPUS_TODAY_SQL, campusDay, isCalendarDate } = require('../utils/campusTime');
const { withTransaction, RequestError, sendError } = require('../services/activity');
const { embedContent } = require('../services/aiHub');
const { refreshAllUserCaches } = require('../services/cacheRefresher');

const router = express.Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, done) => done(null, /^image\/(png|jpe?g|webp|gif)$/.test(file.mimetype))
});

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const readPayload = (body = {}) => {
  let data = body;
  if (body.data !== undefined) {
    try {
      data = typeof body.data === 'string' ? JSON.parse(body.data) : body.data;
    } catch {
      throw new RequestError(400, 'Event details are not valid JSON.');
    }
  }

  const text = (value) => String(value ?? '').trim();
  const event = {
    id: data.id,
    type: text(data.type),
    title: text(data.title),
    date: text(data.date),
    startTime: text(data.start_time) || null,
    venue: text(data.venue),
    description: text(data.description),
    capacity: data.capacity === undefined || data.capacity === null || data.capacity === '' ? null : Number(data.capacity)
  };

  if (!event.type || !event.title || !event.date || !event.venue || !event.description) {
    throw new RequestError(400, 'Type, title, date, venue and description are required.');
  }
  if (!isCalendarDate(event.date)) throw new RequestError(400, 'The event date is not valid.');
  if (event.startTime && !/^([01]\d|2[0-3]):[0-5]\d$/.test(event.startTime)) {
    throw new RequestError(400, 'The start time must be in 24-hour HH:MM format.');
  }
  if (event.capacity !== null && (!Number.isInteger(event.capacity) || event.capacity < 1)) {
    throw new RequestError(400, 'Capacity must be a whole number of at least 1.');
  }
  return event;
};

router.get('/', optionalAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT e.id, e.type, e.title, TO_CHAR(e.date, 'YYYY-MM-DD') AS date, e.start_time, e.capacity,
              e.venue, e.description, e.image_url, e.created_at,
              e.date < ${CAMPUS_TODAY_SQL} AS is_past,
              (SELECT COUNT(*)::INT FROM event_rsvps r WHERE r.event_id = e.id) AS rsvp_count,
              EXISTS (SELECT 1 FROM event_rsvps r WHERE r.event_id = e.id AND r.user_id = $1) AS is_going
         FROM events e
        ORDER BY e.date DESC, e.start_time DESC NULLS LAST, e.id DESC`,
      [req.user?.id ?? null]
    );
    res.set('Cache-Control', 'no-store');
    return res.json(rows);
  } catch (error) {
    return sendError(res, error, 'Unable to load events.');
  }
});

router.post('/', requireStaff, upload.single('poster'), async (req, res) => {
  try {
    const event = readPayload(req.body);
    const isUpdate = event.id !== undefined && event.id !== null;
    if (!isUpdate && event.date < campusDay()) throw new RequestError(400, 'The event date has already passed.');
    const values = [
      event.type, event.title, event.date, event.startTime, event.venue, event.description, event.capacity,
      req.file?.buffer ?? null
    ];

    const { rows } = isUpdate
      ? await getPool().query(
          `UPDATE events
              SET type = $1, title = $2, date = $3, start_time = $4, venue = $5, description = $6,
                  capacity = $7, poster = COALESCE($8, poster)
            WHERE id = $9
            RETURNING id`,
          [...values, parseId(event.id)]
        )
      : await getPool().query(
          `INSERT INTO events (type, title, date, start_time, venue, description, capacity, poster)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
           RETURNING id`,
          values
        );
    if (rows.length === 0) throw new RequestError(404, 'Event not found.');

    const eventId = rows[0].id;
    embedContent({ type: 'event', id: eventId, text: `${event.type} ${event.title} ${event.description}` })
      .then(() => refreshAllUserCaches())
      .catch((err) => console.warn(`[Events] Recommendation index not updated for event ${eventId}:`, err.message));

    return res.status(isUpdate ? 200 : 201).json({
      success: true,
      id: eventId,
      message: isUpdate ? 'Event updated.' : 'Event created.'
    });
  } catch (error) {
    return sendError(res, error, 'Unable to save the event.');
  }
});

router.delete('/:id', requireStaff, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Invalid event ID.' });

  try {
    const { rowCount } = await getPool().query('DELETE FROM events WHERE id = $1', [id]);
    if (rowCount === 0) return res.status(404).json({ message: 'Event not found.' });
    refreshAllUserCaches();
    return res.json({ success: true });
  } catch (error) {
    return sendError(res, error, 'Unable to delete the event.');
  }
});

const countRsvps = async (client, eventId) => {
  const { rows } = await client.query('SELECT COUNT(*)::INT AS total FROM event_rsvps WHERE event_id = $1', [eventId]);
  return rows[0].total;
};

router.post('/:id/rsvp', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Invalid event ID.' });

  try {
    const rsvpCount = await withTransaction(getPool(), async (client) => {
      const { rows } = await client.query(
        `SELECT id, title, capacity, date < ${CAMPUS_TODAY_SQL} AS is_past FROM events WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const event = rows[0];
      if (!event) throw new RequestError(404, 'Event not found.');
      if (event.is_past) throw new RequestError(409, 'This event has already taken place.');

      const existing = await client.query('SELECT 1 FROM event_rsvps WHERE event_id = $1 AND user_id = $2', [
        id, req.user.id
      ]);
      const total = await countRsvps(client, id);
      if (existing.rowCount > 0) return total;
      if (event.capacity && total >= event.capacity) throw new RequestError(409, `${event.title} is full.`);

      await client.query('INSERT INTO event_rsvps (event_id, user_id) VALUES ($1, $2)', [id, req.user.id]);
      return total + 1;
    });
    return res.json({ success: true, is_going: true, rsvp_count: rsvpCount });
  } catch (error) {
    return sendError(res, error, 'Unable to save your RSVP.');
  }
});

router.delete('/:id/rsvp', requireAuth, async (req, res) => {
  const id = parseId(req.params.id);
  if (!id) return res.status(400).json({ message: 'Invalid event ID.' });

  try {
    await getPool().query('DELETE FROM event_rsvps WHERE event_id = $1 AND user_id = $2', [id, req.user.id]);
    return res.json({ success: true, is_going: false, rsvp_count: await countRsvps(getPool(), id) });
  } catch (error) {
    return sendError(res, error, 'Unable to cancel your RSVP.');
  }
});

module.exports = router;
