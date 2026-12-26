const express = require('express');
const fs = require('fs/promises');

const { auditLogFile } = require('../middleware/auditMiddleware');
const { requireAdmin } = require('../utils/auth');
const { campusDay } = require('../utils/campusTime');

const router = express.Router();

const readLogLines = async () => {
  try {
    const content = await fs.readFile(auditLogFile, 'utf-8');
    return content.split('\n').filter((line) => line.trim() !== '');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
};

const sendLog = (selectLines) => async (req, res) => {
  try {
    const lines = selectLines(await readLogLines(), req);
    res.set('Cache-Control', 'no-store');
    return res.type('text/plain').send(lines.join('\n'));
  } catch (error) {
    console.error('[Audit] Failed to read audit log:', error);
    return res.status(500).json({ message: 'Failed to read the audit log.' });
  }
};

router.use(requireAdmin);

router.get(
  '/',
  sendLog((lines, req) =>
    req.query.filter === 'today' ? lines.filter((line) => line.startsWith(campusDay(0))) : lines
  )
);

router.get('/previous-day', sendLog((lines) => lines.filter((line) => line.startsWith(campusDay(1)))));

module.exports = router;
