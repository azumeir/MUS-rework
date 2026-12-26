const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { sendRequest, srcModule, startServer, stopServer, stubDatabase } = require('./support/helpers');

test('log times and days follow Singapore, not the server clock', async (t) => {
  const file = process.env.AUDIT_LOG_FILE;
  fs.rmSync(file, { force: true });
  t.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T16:29:05Z') });
  stubDatabase(async () => null);
  const { auditMiddleware } = require(srcModule('middleware/auditMiddleware'));
  const auditRoutes = require(srcModule('routes/audit'));
  const server = await startServer((app) => {
    app.use(auditMiddleware);
    app.post('/api/events', (_req, res) => res.sendStatus(201));
    app.use('/logs', auditRoutes);
  });
  t.after(() => stopServer(server));

  await sendRequest(server, { method: 'POST', path: '/api/events', as: 5 });
  let log = '';
  while (!log.includes('/api/events')) {
    log = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    await new Promise(setImmediate);
  }
  assert.match(log, /^2026-12-27:00:29:05 \[POST\] \/api\/events by user 5 /);
  fs.appendFileSync(file, '2026-12-26:23:59:59 [POST] /api/polls by user 5 from x Status: 201, Duration: 1ms\n');

  const today = await sendRequest(server, { path: '/logs?filter=today', as: 5 });
  const yesterday = await sendRequest(server, { path: '/logs/previous-day', as: 5 });
  assert.match(today.body, /\/api\/events/);
  assert.doesNotMatch(today.body, /\/api\/polls/);
  assert.match(yesterday.body, /\/api\/polls/);
  assert.doesNotMatch(yesterday.body, /\/api\/events/);
});
