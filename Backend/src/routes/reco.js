const express = require('express');
const {
  getAiHealth,
  logInteraction,
  getVisitorDashboardRecommendations,
  updateUserInterestsEmbedding,
} = require("../services/aiHub");
const { getPool } = require('../db');
const { readUserIdFromRequest, requireAuth, requireStaff } = require('../utils/auth');

const router = express.Router();

router.get('/status', requireStaff, async (_req, res) => {
  try {
    await getAiHealth();
    return res.json({ online: true });
  } catch {
    return res.json({ online: false });
  }
});

router.post('/interact', requireAuth, async (req, res) => {
  const { event_id: eventId, action, timestamp } = req.body || {};
  if (!eventId || !action) {
    return res.status(400).json({ message: 'event_id and action are required.' });
  }

  try {
    return res.json(await logInteraction({ userId: req.user.id, eventId, action, timestamp }));
  } catch (err) {
    console.error('[Reco] AI interact error:', err.message);
    return res.status(503).json({ message: 'The recommendation service is unavailable.' });
  }
});

router.post("/visitor-dashboard", async (req, res) => {
  try {
    const { interestsText, kHeadline, kPosts, kPolls } = req.body || {};

    if (!interestsText || typeof interestsText !== "string") {
      return res
        .status(400)
        .json({ error: "interestsText (string) is required" });
    }

    const data = await getVisitorDashboardRecommendations({
      interestsText: interestsText.trim(),
      kHeadline: kHeadline || 12,
      kPosts: kPosts || 6,
      kPolls: kPolls || 6,
    });

    return res.json(data || { headline: [], posts: [], polls: [] });
  } catch (err) {
    console.error("Error in POST /api/reco/visitor-dashboard:", err);
    return res.status(500).json({ error: "failed_to_recommend" });
  }
});

router.get('/interests', async (req, res) => {
  try {
    const userId = readUserIdFromRequest(req);
    if (!userId) {
      return res.json({ interests: [], interestsText: '' });
    }
    const pool = getPool();
    const { rows } = await pool.query('SELECT interests_text FROM users WHERE id = $1', [userId]);
    const text = rows[0]?.interests_text || '';
    const interests = text ? text.split(',').map((s) => s.trim()).filter(Boolean) : [];
    return res.json({ interests, interestsText: text });
  } catch (err) {
    console.error('[Reco] Get interests error:', err);
    return res.status(500).json({ error: 'Failed to fetch user interests' });
  }
});

router.post('/interests', requireAuth, async (req, res) => {
  const { interests } = req.body || {};
  if (!Array.isArray(interests) || interests.length > 30 || interests.some((item) => typeof item !== 'string' || item.length > 80)) {
    return res.status(400).json({ message: 'Interests must be a list of up to 30 short topics.' });
  }

  try {
    const interestsText = interests.map((item) => item.trim()).filter(Boolean).join(', ');
    await getPool().query('UPDATE users SET interests_text = $1, updated_at = NOW() WHERE id = $2', [
      interestsText, req.user.id
    ]);
    await getPool().query('DELETE FROM rec_suggestion_cache WHERE user_id = $1', [req.user.id]);
    updateUserInterestsEmbedding({ userId: req.user.id, interestsText }).catch((err) =>
      console.warn('[Reco] Interest embedding not updated:', err.message)
    );
    return res.json({ success: true, message: 'Interests saved.', interests });
  } catch (err) {
    console.error('[Reco] Save interests error:', err);
    return res.status(500).json({ message: 'Unable to save your interests.' });
  }
});

router.get('/', async (req, res) => {
  try {
    const pool = getPool();
    const [newsRes, eventsRes, pollsRes] = await Promise.all([
      pool.query('SELECT id, title, summary, image_url, published_at FROM campus_news ORDER BY published_at DESC LIMIT 5'),
      pool.query('SELECT id, type, title, date, venue, description, image_url FROM events ORDER BY date ASC LIMIT 5'),
      pool.query('SELECT id, title, description FROM polls WHERE is_active = true ORDER BY created_at DESC LIMIT 3')
    ]);

    return res.json({
      recommendations: {
        headline: newsRes.rows,
        events: eventsRes.rows,
        polls: pollsRes.rows
      }
    });
  } catch (err) {
    console.error('[Reco] Get recommendations error:', err);
    return res.status(500).json({ error: 'Failed to fetch recommendations' });
  }
});

module.exports = router;
