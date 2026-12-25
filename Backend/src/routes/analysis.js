const express = require('express');
const router = express.Router();
const { getPool } = require('../db');
const { requireStaff } = require('../utils/auth');

router.use(requireStaff);

const pad = (n) => String(n).padStart(2, '0');
const formatDateTime = (val) => {
  if (!val) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}:${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

router.get('/polls', async (req, res) => {
  const pool = getPool();
  try {
    const pollsQuery = `
      SELECT 
        p.id,
        p.title,
        p.description,
        p.is_active AS "isActive",
        p.expires_at AS "expiresAt",
        p.created_at AS "createdAt",
        COUNT(DISTINCT pv.id) AS "totalVotes"
      FROM polls p
      LEFT JOIN poll_votes pv ON p.id = pv.poll_id
      GROUP BY p.id
      ORDER BY p.created_at DESC
    `;

    const pollsResult = await pool.query(pollsQuery);

    const optionsResult = await pool.query(
      `SELECT po.id, po.poll_id, po.label, COUNT(pv.id)::INT AS votes
         FROM poll_options po
         LEFT JOIN poll_votes pv ON po.id = pv.option_id
        GROUP BY po.id
        ORDER BY po.id`
    );

    const pollsWithOptions = pollsResult.rows.map((poll) => {
        const totalVotes = parseInt(poll.totalVotes) || 0;

        const colors = ['#c2577e', '#5a2154', '#a04573', '#dc92ac', '#8b3a62', '#6d2c5a'];

        const options = optionsResult.rows.filter((o) => o.poll_id === poll.id).map((o, i) => ({
          id: o.id,
          name: o.label,
          votes: parseInt(o.votes) || 0,
          percentage: totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0,
          color: colors[i % colors.length]
        }));

        const now = new Date();
        const expiresAt = poll.expiresAt ? new Date(poll.expiresAt) : null;
        const status = poll.isActive && (!expiresAt || expiresAt > now) ? 'active' : 'completed';

        return {
          id: poll.id,
          title: poll.title,
          description: poll.description,
          status,
          endDate: expiresAt ? formatDateTime(expiresAt) : 'Ongoing',
          totalVotes,
          options
        };
    });

    res.json(pollsWithOptions);
  } catch (err) {
    console.error('Error loading poll analysis:', err);
    res.status(500).json({ error: 'Failed to fetch poll analysis' });
  }
});

router.get('/students', async (req, res) => {
  const pool = getPool();
  try {
    const q = `
      SELECT 
        u.id,
        u.first_name AS "firstName",
        u.last_name AS "lastName",
        u.student_id AS "studentId",
        rp.points,
        rp.updated_at AS "lastUpdated"
      FROM reward_points rp
      JOIN users u ON rp.user_id = u.id
      WHERE u.role = 'Student'
      ORDER BY rp.points DESC
      LIMIT 10
    `;

    const studentsResult = await pool.query(q);

    if (!studentsResult.rows) {
      return res.json([]);
    }

    const data = studentsResult.rows.map((s) => ({
      id: s.id,
      name: `${s.firstName} ${s.lastName}`,
      studentId: s.studentId,
      totalPoints: s.points,
      lastUpdated: s.lastUpdated
    }));

    res.json(data);
  } catch (err) {
    console.error('Error loading students:', err);
    res.status(500).json({ error: 'Failed to fetch students analysis' });
  }
});

/* ============================================================
   3. STATS SUMMARY
   ============================================================ */
router.get('/stats', async (req, res) => {
  const pool = getPool();
  try {
    const activePolls = await pool.query(`
      SELECT COUNT(*) FROM polls 
      WHERE is_active = true AND (expires_at IS NULL OR expires_at > NOW())
    `);

    const votesToday = await pool.query(`
      SELECT COUNT(*) FROM poll_votes
      WHERE DATE(created_at) = CURRENT_DATE
    `);

    const totalStudents = await pool.query(`
      SELECT COUNT(*) FROM users WHERE role = 'Student'
    `);

    res.json({
      activePolls: parseInt(activePolls.rows[0].count),
      votesToday: parseInt(votesToday.rows[0].count),
      totalStudents: parseInt(totalStudents.rows[0].count),
    });
  } catch (err) {
    console.error('Error loading stats:', err);
    res.status(500).json({ error: 'Failed to load stats' });
  }
});

module.exports = router;
