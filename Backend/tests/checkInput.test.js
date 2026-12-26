const test = require('node:test');
const assert = require('node:assert/strict');
const { sendRequest, srcModule, startServer, stopServer, stubDatabase } = require('./support/helpers');

test('input the database cannot store is refused before it reaches a query', async (t) => {
  const queries = [];
  stubDatabase(async (sql) => {
    queries.push(sql);
    return null;
  });
  const { checkInput } = require(srcModule('middleware/checkInput'));
  const events = require(srcModule('routes/events'));
  const users = require(srcModule('routes/users'));
  const calendar = require(srcModule('routes/calendar'));
  const server = await startServer((app) => {
    app.use(checkInput);
    app.use('/api/events', events);
    app.use('/api/users', users);
    app.use('/api/calendar', calendar);
  });
  t.after(() => stopServer(server));
  const status = async (method, path, as, body) => (await sendRequest(server, { method, path, as, body })).status;
  const event = { type: 'Social', title: 'Quiz', venue: 'Library', description: 'Fun' };

  assert.equal(await status('DELETE', '/api/events/99999999999999', 6), 404);
  assert.equal(await status('POST', '/api/calendar', 7, { title: 'a\0b', date: '2027-01-01' }), 400);
  assert.equal(await status('POST', '/api/calendar', 7, { title: 'a', date: '2026-02-31' }), 400);
  assert.equal(await status('POST', '/api/calendar', 7, { title: 'a', date: '2027-01-01', time: 'soon' }), 400);
  assert.equal(await status('DELETE', '/api/calendar/1.5', 7), 400);
  assert.equal(await status('POST', '/api/events', 6, { ...event, date: '2020-01-01' }), 400);
  assert.equal(await status('PATCH', '/api/users/me', 7, { firstName: ' ' }), 400);
  assert.equal(await status('PATCH', '/api/users/me', 7, { firstName: { a: 1 } }), 400);
  assert.equal(await status('PATCH', '/api/users/me', 7, { phone: '1'.repeat(31) }), 400);
  assert.equal(await status('POST', '/api/users', 5, { email: 'nobody', password: 'Abcdef12!', role: 'Staff' }), 400);
  assert.deepEqual(queries, []);
});
