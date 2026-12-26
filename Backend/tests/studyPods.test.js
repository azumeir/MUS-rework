const test = require('node:test');
const assert = require('node:assert/strict');
const { sendRequest, srcModule, startServer, stopServer, stubDatabase } = require('./support/helpers');

test('a student cannot hold two study pods at the same time', async (t) => {
  const writes = [];
  stubDatabase(async (sql) => {
    if (/^\s*INSERT/.test(sql)) writes.push(sql);
    return /WHERE user_id = \$1/.test(sql) ? { rowCount: 1, rows: [{ pod_name: 'Pod A' }] } : null;
  });
  const studyPods = require(srcModule('routes/studyPods'));
  const { campusDay } = require(srcModule('utils/campusTime'));
  const server = await startServer((app) => app.use('/api/study-pods', studyPods));
  t.after(() => stopServer(server));

  const tomorrow = campusDay(-1);
  const { body } = await sendRequest(server, { path: `/api/study-pods?date=${tomorrow}`, as: 7 });
  const response = await sendRequest(server, {
    method: 'POST',
    path: '/api/study-pods/reserve',
    as: 7,
    body: { podId: body.pods[0].podId, date: tomorrow, timeSlot: body.timeSlots[0] }
  });

  assert.equal(response.status, 409);
  assert.match(response.body.message, /already have Pod A/);
  assert.deepEqual(writes, []);
});
