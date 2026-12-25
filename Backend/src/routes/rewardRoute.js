const express = require('express');

const { getPool } = require('../db');
const { requireAuth } = require('../utils/auth');
const { adjustPoints, recordActivity, withTransaction, RequestError, sendError } = require('../services/activity');

const router = express.Router();

router.post('/claim', requireAuth, async (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token.trim() : '';
  if (!token) {
    return res.status(400).json({ message: 'A reward code is required.' });
  }

  try {
    const result = await withTransaction(getPool(), async (client) => {
      const { rows } = await client.query(
        `SELECT r.id, r.points, r.competition_id, c.title
           FROM reward r
           JOIN competition c ON c.id = r.competition_id
          WHERE LOWER(r.rewardToken) = LOWER($1)`,
        [token]
      );
      const reward = rows[0];
      if (!reward) {
        throw new RequestError(404, 'That reward code was not recognised.');
      }

      const registration = await client.query(
        'SELECT 1 FROM competition_registrations WHERE competition_id = $1 AND user_id = $2 LIMIT 1',
        [reward.competition_id, req.user.id]
      );
      if (registration.rowCount === 0) {
        throw new RequestError(403, `Only participants of ${reward.title} can claim this reward.`);
      }

      const claim = await client.query(
        `INSERT INTO reward_claims (user_id, reward_id, points)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id, reward_id) DO NOTHING
         RETURNING id`,
        [req.user.id, reward.id, reward.points]
      );
      if (claim.rowCount === 0) {
        throw new RequestError(409, 'You have already claimed this reward.');
      }

      const totalPoints = await adjustPoints(client, req.user.id, reward.points);
      await recordActivity(client, req.user.id, reward.title, `Reward claimed (+${reward.points} pts)`);
      return { rewardTitle: reward.title, pointsAwarded: reward.points, totalPoints };
    });

    return res.json({
      success: true,
      message: `Reward claimed for ${result.rewardTitle}. +${result.pointsAwarded} points.`,
      ...result
    });
  } catch (error) {
    return sendError(res, error, 'Unable to claim this reward.');
  }
});

router.get('/points/:userId', requireAuth, async (req, res) => {
  const userId = Number(req.params.userId);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ message: 'Invalid user ID.' });
  }
  if (userId !== req.user.id && !req.user.isStaff) {
    return res.status(403).json({ message: 'You can only view your own points.' });
  }

  try {
    const { rows } = await getPool().query('SELECT points FROM reward_points WHERE user_id = $1', [userId]);
    return res.json({ success: true, points: rows[0]?.points ?? 0 });
  } catch (error) {
    return sendError(res, error, 'Unable to load reward points.');
  }
});

module.exports = router;
