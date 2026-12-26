const fs = require('fs');
const path = require('path');

const { readUserIdFromRequest } = require('../utils/auth');

const auditLogFile = process.env.AUDIT_LOG_FILE || path.join(__dirname, '../logs/audit.log');
fs.mkdirSync(path.dirname(auditLogFile), { recursive: true });

const logStream = fs.createWriteStream(auditLogFile, { flags: 'a' });
const AUDITED_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

const pad = (n) => String(n).padStart(2, '0');

const formatLogTimestamp = (date = new Date()) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
  `:${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

const auditMiddleware = (req, res, next) => {
  if (!AUDITED_METHODS.has(req.method)) return next();

  const startTime = Date.now();

  res.on('finish', () => {
    const actor = req.signedInUserId ?? readUserIdFromRequest(req);
    logStream.write(
      `${formatLogTimestamp()} [${req.method}] ${req.originalUrl.split('?')[0]} by ${actor ? `user ${actor}` : 'anonymous'} ` +
        `from ${req.ip} Status: ${res.statusCode}, Duration: ${Date.now() - startTime}ms\n`
    );
  });

  next();
};

module.exports = { auditMiddleware, auditLogFile };
