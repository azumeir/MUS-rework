const express = require('express');
const crypto = require('crypto');

const { getPool } = require('../db');
const { optionalAuth, requireAuth } = require('../utils/auth');
const { campusNow, isCalendarDate } = require('../utils/campusTime');
const { adjustPoints, recordActivity, withTransaction, RequestError, sendError } = require('../services/activity');

const router = express.Router();

const DEFAULT_PODS = [
  {
    podId: 'BK-201',
    podName: 'Collaborative Pod 2.01',
    building: 'Boola Katitjin (Building 360)',
    level: 'Level 2',
    capacity: 6,
    facilities: ['Dual 4K Displays', 'Power Sockets', 'Whiteboard', 'Air Conditioned'],
    description: 'Designed for team brainstorming and group assignment sprints with expansive desk space.'
  },
  {
    podId: 'BK-204',
    podName: 'Media & Code Pod 2.04',
    building: 'Boola Katitjin (Building 360)',
    level: 'Level 2',
    capacity: 4,
    facilities: ['Presentation Screen', 'USB-C Dock', 'Acoustic Glass', 'Ergonomic Chairs'],
    description: 'Acoustically insulated pod tailored for pair coding and software presentations.'
  },
  {
    podId: 'BK-302',
    podName: 'Team Presentation Pod 3.02',
    building: 'Boola Katitjin (Building 360)',
    level: 'Level 3',
    capacity: 8,
    facilities: ['Wireless Screen Casting', 'Conference Camera', 'Whiteboard Wall', 'Power Strip'],
    description: 'Spacious collaborative pod equipped for practice presentations and seminar reviews.'
  },
  {
    podId: 'BK-308',
    podName: 'Silent Study Pod 3.08',
    building: 'Boola Katitjin (Building 360)',
    level: 'Level 3',
    capacity: 2,
    facilities: ['Ultra-Quiet Zone', 'Warm Desk Lamps', 'High-Speed USB-C', 'Power Outlets'],
    description: 'Quiet sanctuary pod optimized for intense exam preparation and focused reading.'
  },
  {
    podId: 'BK-401',
    podName: 'High-Tech Project Pod 4.01',
    building: 'Boola Katitjin (Building 360)',
    level: 'Level 4',
    capacity: 6,
    facilities: ['Digital Interactive Board', 'Standing Desk Converter', 'Dual Monitors', 'Ethernet'],
    description: 'Top-floor panoramic pod ideal for final-year engineering and computer science capstones.'
  },
  {
    podId: 'LIB-102',
    podName: 'Library Discussion Booth 1.02',
    building: 'Library (Building 430)',
    level: 'Level 1',
    capacity: 4,
    facilities: ['Wall Screen', 'HDMI & USB-C', 'Soft Acoustic Booth Seating'],
    description: 'Convenient ground-floor booth right next to the 24/7 IT Academic Helpdesk.'
  },
  {
    podId: 'LIB-205',
    podName: 'Library Deep Focus Pod 2.05',
    building: 'Library (Building 430)',
    level: 'Level 2',
    capacity: 2,
    facilities: ['Designated Quiet Floor', 'Bushland Garden View', 'Ergonomic Task Lighting'],
    description: 'Peaceful reading and research booth overlooking the native campus gum trees.'
  }
];

const TIME_SLOTS = [
  '08:30 - 10:30',
  '10:30 - 12:30',
  '12:30 - 14:30',
  '14:30 - 16:30',
  '16:30 - 18:30',
  '18:30 - 20:30'
];

const RESERVATION_POINTS = 15;
const MAX_ADVANCE_DAYS = 60;
const RESERVATION_COLUMNS = `id, building, pod_id, pod_name, level,
  TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date, time_slot, capacity, booking_ref, created_at`;

const slotHasStarted = (date, timeSlot, now = campusNow()) =>
  date < now.date || (date === now.date && timeSlot.slice(0, 5) <= now.time);

router.get('/', optionalAuth, async (req, res) => {
  const date = req.query.date || campusNow().date;
  if (!isCalendarDate(date)) {
    return res.status(400).json({ message: 'The date is not valid.' });
  }

  try {
    const { rows } = await getPool().query(
      `SELECT id, pod_id, TO_CHAR(reservation_date, 'YYYY-MM-DD') AS reservation_date, time_slot,
              COALESCE(user_id = $2, FALSE) AS is_mine
         FROM study_pod_reservations
        WHERE reservation_date = $1`,
      [date, req.user?.id ?? null]
    );
    return res.json({
      date,
      timeSlots: TIME_SLOTS,
      closedSlots: TIME_SLOTS.filter((slot) => slotHasStarted(date, slot)),
      pods: DEFAULT_PODS,
      reservations: rows
    });
  } catch (error) {
    return sendError(res, error, 'Unable to load study pods.');
  }
});

router.get('/my-reservations', requireAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT ${RESERVATION_COLUMNS}
         FROM study_pod_reservations
        WHERE user_id = $1 AND reservation_date >= $2
        ORDER BY reservation_date ASC, time_slot ASC`,
      [req.user.id, campusNow().date]
    );
    return res.json({ reservations: rows });
  } catch (error) {
    return sendError(res, error, 'Unable to load your reservations.');
  }
});

router.post('/reserve', requireAuth, async (req, res) => {
  const { podId, date, timeSlot } = req.body || {};
  const pod = DEFAULT_PODS.find((item) => item.podId === podId);
  if (!pod) return res.status(400).json({ message: 'That study pod does not exist.' });
  if (!TIME_SLOTS.includes(timeSlot)) return res.status(400).json({ message: 'That time slot does not exist.' });
  if (!isCalendarDate(date)) return res.status(400).json({ message: 'The reservation date is not valid.' });
  if (slotHasStarted(date, timeSlot)) {
    return res.status(400).json({ message: 'That time slot has already started. Choose a later one.' });
  }
  if (date > campusNow(new Date(Date.now() + MAX_ADVANCE_DAYS * 86400000)).date) {
    return res.status(400).json({ message: `Pods can be booked up to ${MAX_ADVANCE_DAYS} days ahead.` });
  }

  try {
    const reservation = await withTransaction(getPool(), async (client) => {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pod:${podId}:${date}:${timeSlot}`]);
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`pod-user:${req.user.id}:${date}:${timeSlot}`]);
      const conflict = await client.query(
        'SELECT 1 FROM study_pod_reservations WHERE pod_id = $1 AND reservation_date = $2 AND time_slot = $3',
        [podId, date, timeSlot]
      );
      if (conflict.rowCount > 0) throw new RequestError(409, 'This pod slot is already booked for that date.');
      const ownBooking = await client.query(
        'SELECT pod_name FROM study_pod_reservations WHERE user_id = $1 AND reservation_date = $2 AND time_slot = $3',
        [req.user.id, date, timeSlot]
      );
      if (ownBooking.rowCount > 0) {
        throw new RequestError(409, `You already have ${ownBooking.rows[0].pod_name} at that time. Cancel it first to change pods.`);
      }

      const { rows } = await client.query(
        `INSERT INTO study_pod_reservations (
           user_id, user_name, user_email, building, pod_id, pod_name, level, reservation_date, time_slot, capacity, booking_ref
         )
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING ${RESERVATION_COLUMNS}`,
        [
          req.user.id, req.user.name, req.user.email, pod.building, pod.podId, pod.podName, pod.level, date, timeSlot,
          pod.capacity, `BK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`
        ]
      );
      await adjustPoints(client, req.user.id, RESERVATION_POINTS);
      await recordActivity(client, req.user.id, pod.podName, `Pod reserved (+${RESERVATION_POINTS} pts)`);
      return rows[0];
    });

    return res.status(201).json({
      message: `Study pod reserved. +${RESERVATION_POINTS} points.`,
      reservation,
      bookingRef: reservation.booking_ref
    });
  } catch (error) {
    return sendError(res, error, 'Unable to reserve this study pod.');
  }
});

router.delete('/reserve/:id', requireAuth, async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) return res.status(400).json({ message: 'Invalid reservation ID.' });

  try {
    await withTransaction(getPool(), async (client) => {
      const { rows } = await client.query(
        `SELECT user_id, pod_name, time_slot, TO_CHAR(reservation_date, 'YYYY-MM-DD') AS date
           FROM study_pod_reservations WHERE id = $1 FOR UPDATE`,
        [id]
      );
      const reservation = rows[0];
      if (!reservation) throw new RequestError(404, 'Reservation not found.');
      if (reservation.user_id !== req.user.id && !req.user.isAdmin) {
        throw new RequestError(403, 'You can only cancel your own reservations.');
      }
      if (slotHasStarted(reservation.date, reservation.time_slot)) {
        throw new RequestError(409, 'This reservation has already started and cannot be cancelled.');
      }

      await client.query('DELETE FROM study_pod_reservations WHERE id = $1', [id]);
      if (reservation.user_id) {
        await adjustPoints(client, reservation.user_id, -RESERVATION_POINTS);
        await recordActivity(client, reservation.user_id, reservation.pod_name, `Pod reservation cancelled (-${RESERVATION_POINTS} pts)`);
      }
    });
    return res.json({ message: `Reservation cancelled. ${RESERVATION_POINTS} points were returned.`, id });
  } catch (error) {
    return sendError(res, error, 'Unable to cancel this reservation.');
  }
});

module.exports = router;
