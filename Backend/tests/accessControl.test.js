const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');

const { sendRequest, stopServer, stubDatabase } = require('./support/helpers');

const STUDENT = 7;

const SIGN_IN_REQUIRED = [
  ['GET', '/api/users/me'],
  ['PATCH', '/api/users/7'],
  ['GET', '/api/users/attendance-logs'],
  ['POST', '/api/reward/claim'],
  ['GET', '/api/reward/points/7'],
  ['POST', '/api/timetable/check-in'],
  ['GET', '/api/timetable/my-attendance'],
  ['GET', '/api/timetable/units'],
  ['PUT', '/api/timetable/units/ICT167/enrolment'],
  ['DELETE', '/api/timetable/units/ICT167/enrolment'],
  ['POST', '/api/competition/register'],
  ['POST', '/api/events/1/rsvp'],
  ['POST', '/api/merch/orders'],
  ['GET', '/api/merch/orders/mine'],
  ['POST', '/api/study-pods/reserve'],
  ['DELETE', '/api/study-pods/reserve/1'],
  ['GET', '/api/study-pods/my-reservations'],
  ['POST', '/api/community-posts'],
  ['POST', '/api/community-posts/1/comments'],
  ['DELETE', '/api/community-posts/1/comments/1'],
  ['POST', '/api/feedback'],
  ['POST', '/api/reco/interests'],
  ['GET', '/api/pass']
];

const STAFF_ONLY = [
  ['GET', '/api/users'],
  ['POST', '/api/users'],
  ['PATCH', '/api/users/99/role'],
  ['DELETE', '/api/users/99'],
  ['POST', '/api/users/reset-sandbox'],
  ['GET', '/logs'],
  ['GET', '/logs/previous-day'],
  ['GET', '/api/analysis/stats'],
  ['GET', '/api/reco/status'],
  ['POST', '/api/events'],
  ['DELETE', '/api/events/1'],
  ['POST', '/api/competition'],
  ['DELETE', '/api/competition/1'],
  ['POST', '/api/polls'],
  ['DELETE', '/api/polls/1'],
  ['PATCH', '/api/community-posts/1/status'],
  ['GET', '/api/feedback/moderation'],
  ['PATCH', '/api/feedback/1'],
  ['GET', '/api/merch/orders'],
  ['PATCH', '/api/merch/orders/1'],
  ['POST', '/api/merch/products'],
  ['POST', '/api/timetable/1/open-check-in'],
  ['POST', '/api/pass/verify']
];

describe('access control', () => {
  let server;
  let writes;

  before(async () => {
    writes = [];
    stubDatabase(async (text) => {
      if (/^\s*(INSERT|UPDATE|DELETE)/i.test(text)) writes.push(text);
      return null;
    });
    server = require('../src/app').listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
  });

  after(() => stopServer(server));

  for (const [method, path] of [...SIGN_IN_REQUIRED, ...STAFF_ONLY]) {
    it(`${method} ${path} refuses visitors, even with a spoofed user header`, async () => {
      const res = await sendRequest(server, {
        method, path, headers: { 'x-user-id': '5' }, body: method === 'GET' ? null : {}
      });
      assert.equal(res.status, 401);
      assert.deepEqual(writes, []);
    });
  }

  for (const [method, path] of STAFF_ONLY) {
    it(`${method} ${path} refuses students`, async () => {
      const res = await sendRequest(server, { method, path, as: STUDENT, body: method === 'GET' ? null : {} });
      assert.equal(res.status, 403);
      assert.deepEqual(writes, []);
    });
  }

  it('stops a student editing another profile or their own student ID', async () => {
    const other = await sendRequest(server, { method: 'PATCH', path: '/api/users/99', as: STUDENT, body: { firstName: 'X' } });
    const ownId = await sendRequest(server, { method: 'PATCH', path: '/api/users/7', as: STUDENT, body: { studentId: '1' } });
    assert.equal(other.status, 403);
    assert.equal(ownId.status, 403);
  });

  it('answers malformed JSON with a 400', async () => {
    const res = await sendRequest(server, {
      method: 'POST', path: '/api/auth/login', headers: { 'Content-Type': 'application/json' }, body: '{'
    });
    assert.equal(res.status, 400);
  });
});
