const express = require('express');
const { getPool } = require('../db');
const { readUserIdFromRequest } = require('../utils/auth');
const { isCalendarDate } = require('../utils/campusTime');

const router = express.Router();

const MAX_TITLE_LENGTH = 160;

const findProblem = ({ title, time }) => {
  if (title && title.length > MAX_TITLE_LENGTH) return `Keep the title under ${MAX_TITLE_LENGTH} characters.`;
  if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return 'The time must be in 24-hour HH:MM format.';
  return '';
};

const toDateOnly = (val) => {
  if (!val) return null;
  if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    return val;
  }
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return null;
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
};

// POST /api/calendar - create personal calendar event
router.post('/', async (req, res) => {
  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required to create calendar events.' });
  }

  const { title, date, time, category } = req.body || {};
  const normalizedTitle = typeof title === 'string' ? title.trim() : '';
  const normalizedDate = isCalendarDate(date) ? date : null;
  const normalizedTime = typeof time === 'string' && time.trim() ? time.trim() : null;
  const normalizedCategory = typeof category === 'string' && category.trim() ? category.trim() : 'personal';

  if (!normalizedTitle) {
    return res.status(400).json({ message: 'Title is required.' });
  }
  const problem = findProblem({ title: normalizedTitle, time: normalizedTime });
  if (problem) {
    return res.status(400).json({ message: problem });
  }
  if (!normalizedDate) {
    return res.status(400).json({ message: 'A valid date (YYYY-MM-DD) is required.' });
  }

  const pool = getPool();
  try {
    const insertRes = await pool.query(
      `INSERT INTO user_calendar_items (user_id, source_type, source_id, title, date, time, category)
       VALUES ($1, 'personal', nextval(pg_get_serial_sequence('user_calendar_items', 'id')), $2, $3, $4, $5)
       RETURNING id, user_id, title, date, time, category, created_at`,
      [userId, normalizedTitle, normalizedDate, normalizedTime, normalizedCategory]
    );

    const row = insertRes.rows[0];
    return res.status(201).json({
      id: row.id,
      title: row.title,
      date: toDateOnly(row.date),
      time: row.time || '',
      type: (row.category || 'personal').toLowerCase(),
      category: row.category || 'personal',
      is_personal: true,
      can_edit: true
    });
  } catch (err) {
    console.error('Create calendar event failed:', err);
    return res.status(500).json({ message: 'Unable to create calendar event.' });
  }
});

// PUT /api/calendar/:id - update personal calendar event
router.put('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'Invalid calendar event ID.' });
  }

  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required to update calendar events.' });
  }

  const { title, date, time, category } = req.body || {};
  const normalizedTitle = typeof title === 'string' && title.trim() ? title.trim() : null;
  const normalizedDate = isCalendarDate(date) ? date : null;
  const timeProvided = typeof time === 'string' || time === null;
  const normalizedTime = typeof time === 'string' && time.trim() ? time.trim() : null;
  const normalizedCategory = typeof category === 'string' && category.trim() ? category.trim() : null;
  const problem = findProblem({ title: normalizedTitle, time: normalizedTime });
  if (problem) {
    return res.status(400).json({ message: problem });
  }
  if (date && !normalizedDate) {
    return res.status(400).json({ message: 'A valid date (YYYY-MM-DD) is required.' });
  }

  const pool = getPool();
  try {
    const check = await pool.query(
      `SELECT id, user_id FROM user_calendar_items WHERE id = $1`,
      [id]
    );
    if (check.rowCount === 0) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }

    if (Number(check.rows[0].user_id) !== Number(userId)) {
      return res.status(403).json({ message: 'You are not authorized to edit this calendar event.' });
    }

    const updateRes = await pool.query(
      `UPDATE user_calendar_items
       SET title = COALESCE($1, title),
           date = COALESCE($2, date),
           time = CASE WHEN $3::boolean THEN $4 ELSE time END,
           category = COALESCE($5, category),
           updated_at = NOW()
       WHERE id = $6 AND user_id = $7
       RETURNING id, user_id, title, date, time, category, updated_at`,
      [
        normalizedTitle,
        normalizedDate,
        timeProvided,
        normalizedTime,
        normalizedCategory,
        id,
        userId
      ]
    );

    const row = updateRes.rows[0];
    return res.json({
      id: row.id,
      title: row.title,
      date: toDateOnly(row.date),
      time: row.time || '',
      type: (row.category || 'personal').toLowerCase(),
      category: row.category || 'personal',
      is_personal: true,
      can_edit: true
    });
  } catch (err) {
    console.error('Update calendar event failed:', err);
    return res.status(500).json({ message: 'Unable to update calendar event.' });
  }
});

// DELETE /api/calendar/:id - delete personal calendar event
router.delete('/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ message: 'Invalid calendar event ID.' });
  }

  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return res.status(401).json({ message: 'Authentication required to delete calendar events.' });
  }

  const pool = getPool();
  try {
    const check = await pool.query(
      `SELECT id, user_id FROM user_calendar_items WHERE id = $1`,
      [id]
    );
    if (check.rowCount === 0) {
      return res.status(404).json({ message: 'Calendar event not found.' });
    }

    if (Number(check.rows[0].user_id) !== Number(userId)) {
      return res.status(403).json({ message: 'You are not authorized to delete this calendar event.' });
    }

    await pool.query('DELETE FROM user_calendar_items WHERE id = $1 AND user_id = $2', [id, userId]);
    return res.json({ message: 'Calendar event deleted successfully.', id });
  } catch (err) {
    console.error('Delete calendar event failed:', err);
    return res.status(500).json({ message: 'Unable to delete calendar event.' });
  }
});

module.exports = router;
