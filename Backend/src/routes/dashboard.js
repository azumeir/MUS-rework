const express = require('express');

const { getDashboardData } = require('../services/dashboardService');
const { readUserIdFromRequest } = require('../utils/auth');

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const limits = {
      newsLimit: req.query.newsLimit,
      eventsLimit: req.query.eventsLimit,
      pollsLimit: req.query.pollsLimit,
      rewardLimit: req.query.rewardLimit,
      calendarLimit: req.query.calendarLimit
    };

    const userId = readUserIdFromRequest(req);

    const data = await getDashboardData({ limits, userId });
    res.set('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.json(data);
  } catch (error) {
    console.error('Failed to load dashboard data:', error);
    res.status(500).json({ message: 'Unable to load dashboard data.' });
  }
});

module.exports = router;
