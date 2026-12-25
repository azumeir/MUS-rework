const crypto = require('crypto');
const express = require('express');

const { getPool } = require('../db');
const { optionalAuth, requireAuth, requireStaff } = require('../utils/auth');
const { adjustPoints, recordActivity, withTransaction, RequestError, sendError } = require('../services/activity');
const { CAMPUS_TODAY_SQL } = require('../utils/campusTime');

const router = express.Router();

const CHECK_IN_WINDOW_HOURS = 2;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const createCheckInCode = () =>
  Array.from({ length: 6 }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');

const normalizeUnitCode = (value) => String(value || '').trim().toUpperCase();

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

router.get('/', optionalAuth, async (req, res) => {
  try {
    const enrolledUserId = req.user && !req.user.isStaff ? req.user.id : null;
    const { rows } = await getPool().query(`
      SELECT id,
             unit_code AS code,
             title AS name,
             type,
             day_of_week AS day,
             time_display AS time,
             room,
             building,
             instructor,
             check_in_code AS "checkInCode",
             COALESCE(check_in_expires_at > NOW(), FALSE) AS "checkInOpen",
             check_in_expires_at AS "checkInExpiresAt",
             attendance_points AS "attendancePoints"
        FROM timetable_classes
       WHERE $1::INT IS NULL
          OR unit_code IN (SELECT e.unit_code FROM unit_enrolments e WHERE e.user_id = $1)
       ORDER BY id ASC
    `, [enrolledUserId]);

    const classes = rows.map(({ checkInCode, ...session }) => ({
      ...session,
      ...(req.user?.isStaff ? { checkInCode: session.checkInOpen ? checkInCode : null } : {})
    }));

    res.set('Cache-Control', 'no-store');
    return res.json({ success: true, classes });
  } catch (error) {
    return sendError(res, error, 'Unable to load the timetable.');
  }
});

router.get('/units', requireAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT c.unit_code AS code,
              (ARRAY_AGG(c.title ORDER BY c.id))[1] AS name,
              ARRAY_AGG(c.day_of_week || ', ' || c.time_display ORDER BY c.id) AS sessions,
              EXISTS (
                SELECT 1 FROM unit_enrolments e WHERE e.user_id = $1 AND e.unit_code = c.unit_code
              ) AS enrolled
         FROM timetable_classes c
        GROUP BY c.unit_code
        ORDER BY c.unit_code ASC`,
      [req.user.id]
    );
    return res.json({ success: true, units: rows });
  } catch (error) {
    return sendError(res, error, 'Unable to load the units.');
  }
});

router.put('/units/:code/enrolment', requireAuth, async (req, res) => {
  const unitCode = normalizeUnitCode(req.params.code);
  try {
    const unit = await getPool().query('SELECT 1 FROM timetable_classes WHERE unit_code = $1 LIMIT 1', [unitCode]);
    if (unit.rows.length === 0) {
      return res.status(404).json({ message: 'Unit not found.' });
    }
    await getPool().query(
      'INSERT INTO unit_enrolments (user_id, unit_code) VALUES ($1, $2) ON CONFLICT DO NOTHING',
      [req.user.id, unitCode]
    );
    return res.json({ success: true, code: unitCode, enrolled: true });
  } catch (error) {
    return sendError(res, error, 'Unable to add this unit.');
  }
});

router.delete('/units/:code/enrolment', requireAuth, async (req, res) => {
  const unitCode = normalizeUnitCode(req.params.code);
  try {
    await getPool().query(
      'DELETE FROM unit_enrolments WHERE user_id = $1 AND unit_code = $2',
      [req.user.id, unitCode]
    );
    return res.json({ success: true, code: unitCode, enrolled: false });
  } catch (error) {
    return sendError(res, error, 'Unable to remove this unit.');
  }
});

router.post('/:id/open-check-in', requireStaff, async (req, res) => {
  const classId = parseId(req.params.id);
  if (!classId) {
    return res.status(400).json({ message: 'Invalid class ID.' });
  }

  try {
    const { rows } = await getPool().query(
      `UPDATE timetable_classes
          SET check_in_code = $1, check_in_expires_at = NOW() + $2 * INTERVAL '1 hour'
        WHERE id = $3
        RETURNING id, check_in_code AS "checkInCode", check_in_expires_at AS "checkInExpiresAt"`,
      [createCheckInCode(), CHECK_IN_WINDOW_HOURS, classId]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: 'Class session not found.' });
    }
    return res.json({ success: true, ...rows[0], checkInOpen: true });
  } catch (error) {
    return sendError(res, error, 'Unable to open check-in for this class.');
  }
});

router.post('/check-in', requireAuth, async (req, res) => {
  const classId = parseId(req.body?.classId);
  const code = String(req.body?.checkInCode || '').trim().toUpperCase();
  if (!classId || !code) {
    return res.status(400).json({ message: 'A class and check-in code are required.' });
  }

  try {
    const result = await withTransaction(getPool(), async (client) => {
      const { rows } = await client.query(
        `SELECT id, unit_code, title, check_in_code, attendance_points,
                COALESCE(check_in_expires_at > NOW(), FALSE) AS is_open,
                EXISTS (
                  SELECT 1 FROM unit_enrolments e
                   WHERE e.user_id = $2 AND e.unit_code = timetable_classes.unit_code
                ) AS is_enrolled
           FROM timetable_classes
          WHERE id = $1`,
        [classId, req.user.id]
      );
      const session = rows[0];
      if (!session) {
        throw new RequestError(404, 'Class session not found.');
      }
      if (!session.is_enrolled) {
        throw new RequestError(403, `You are not enrolled in ${session.unit_code}. Add it under My units on your timetable first.`);
      }
      if (!session.is_open) {
        throw new RequestError(409, 'Check-in is not open for this class. Ask your instructor to open it.');
      }
      if (session.check_in_code !== code) {
        throw new RequestError(400, 'That check-in code is not correct.');
      }

      const points = session.attendance_points;
      const attendance = await client.query(
        `INSERT INTO class_attendance_records (user_id, class_id, attended_date, points_awarded)
         VALUES ($1, $2, ${CAMPUS_TODAY_SQL}, $3)
         ON CONFLICT (user_id, class_id, attended_date) DO NOTHING
         RETURNING id`,
        [req.user.id, session.id, points]
      );
      if (attendance.rowCount === 0) {
        throw new RequestError(409, 'You have already checked in to this class today.');
      }

      const totalPoints = await adjustPoints(client, req.user.id, points);
      await recordActivity(client, req.user.id, `${session.unit_code}: ${session.title}`, `Class check-in (+${points} pts)`);
      return { classId: session.id, pointsAwarded: points, totalPoints };
    });

    return res.json({
      success: true,
      message: `Attendance recorded. +${result.pointsAwarded} points.`,
      ...result
    });
  } catch (error) {
    return sendError(res, error, 'Unable to complete the check-in.');
  }
});

router.get('/my-attendance', requireAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT class_id,
              TO_CHAR(attended_date, 'YYYY-MM-DD') AS attended_date,
              attended_date = ${CAMPUS_TODAY_SQL} AS is_today,
              points_awarded
         FROM class_attendance_records
        WHERE user_id = $1
        ORDER BY attended_date DESC, id DESC`,
      [req.user.id]
    );
    return res.json({ success: true, attendance: rows });
  } catch (error) {
    return sendError(res, error, 'Unable to load attendance records.');
  }
});

module.exports = router;
