const express = require('express');

const { getPool } = require('../db');
const { requireAuth, requireStaff } = require('../utils/auth');
const { issuePass, readPass } = require('../services/campusPass');
const { recordActivity } = require('../services/activity');

const router = express.Router();

router.get('/', requireAuth, (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json({ ...issuePass(req.user.id), name: req.user.name, studentId: req.user.studentId, role: req.user.role });
});

router.post('/verify', requireStaff, async (req, res) => {
  const { userId, error } = readPass(req.body?.token);
  if (error) {
    return res.status(400).json({ message: error });
  }

  try {
    const { rows } = await getPool().query(
      'SELECT id, role, first_name, last_name, email, student_id FROM users WHERE id = $1',
      [userId]
    );
    const holder = rows[0];
    if (!holder) {
      return res.status(404).json({ message: 'The holder of this pass no longer has an account.' });
    }

    await recordActivity(getPool(), holder.id, 'Campus pass', `Verified by ${req.user.name}`);
    return res.json({
      holder: {
        name: [holder.first_name, holder.last_name].filter(Boolean).join(' ') || holder.email,
        studentId: holder.student_id,
        role: holder.role
      }
    });
  } catch (err) {
    console.error('[Pass] Verification failed:', err);
    return res.status(500).json({ message: 'Unable to verify this pass.' });
  }
});

module.exports = router;
