const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { sendRequest, startServer, stopServer, stubDatabase } = require('./support/helpers');

describe('points, check-in and passes', () => {
  let server;
  let claims;
  let attendance;
  let points;
  let isOpen;
  let isEnrolled;

  beforeEach(async () => {
    claims = new Set();
    attendance = new Set();
    points = 0;
    isOpen = true;
    isEnrolled = true;

    stubDatabase(async (text, params) => {
      if (text.includes('FROM reward r')) {
        return { rows: params[0] === 'REWD-1-AAAA' ? [{ id: 1, points: 50, competition_id: 1, title: 'Quiz' }] : [] };
      }
      if (text.includes('FROM competition_registrations')) return { rowCount: params[1] === 7 ? 1 : 0, rows: [] };
      if (text.includes('INSERT INTO reward_claims')) {
        const key = `${params[0]}:${params[1]}`;
        const isNew = !claims.has(key);
        claims.add(key);
        return { rowCount: isNew ? 1 : 0, rows: [] };
      }
      if (text.includes('INSERT INTO class_attendance_records')) {
        const key = `${params[0]}:${params[1]}`;
        const isNew = !attendance.has(key);
        attendance.add(key);
        return { rowCount: isNew ? 1 : 0, rows: [] };
      }
      if (text.includes('INSERT INTO reward_points')) {
        points += params[1];
        return { rows: [{ points }] };
      }
      if (text.includes('AS "checkInCode"')) {
        return { rows: [{ id: 1, name: 'Lab', checkInCode: 'ABC234', checkInOpen: isOpen, attendancePoints: 20 }] };
      }
      if (text.includes('FROM timetable_classes')) {
        return { rows: [{ id: 1, unit_code: 'ICT1', title: 'Lab', check_in_code: 'ABC234', attendance_points: 20, is_open: isOpen, is_enrolled: isEnrolled }] };
      }
      return null;
    });

    server = await startServer((app) => {
      app.use('/reward', require('../src/routes/rewardRoute'));
      app.use('/timetable', require('../src/routes/timetable'));
      app.use('/pass', require('../src/routes/pass'));
    });
  });

  afterEach(() => stopServer(server));

  const post = (path, as, body) => sendRequest(server, { method: 'POST', path, as, body });

  it('pays a reward once and ignores points sent by the browser', async () => {
    const first = await post('/reward/claim', 7, { token: 'REWD-1-AAAA', points: 99999 });
    const second = await post('/reward/claim', 7, { token: 'REWD-1-AAAA' });
    assert.equal(first.status, 200);
    assert.equal(first.body.pointsAwarded, 50);
    assert.equal(second.status, 409);
    assert.equal(points, 50);
  });

  it('refuses unknown reward codes and people who did not take part', async () => {
    assert.equal((await post('/reward/claim', 7, { token: 'NOPE' })).status, 404);
    assert.equal((await post('/reward/claim', 99, { token: 'REWD-1-AAAA' })).status, 403);
    assert.equal(points, 0);
  });

  it('shows the check-in code to staff only', async () => {
    const student = await sendRequest(server, { path: '/timetable', as: 7 });
    const staff = await sendRequest(server, { path: '/timetable', as: 6 });
    assert.equal('checkInCode' in student.body.classes[0], false);
    assert.equal(staff.body.classes[0].checkInCode, 'ABC234');
  });

  it('counts one check-in per class per day', async () => {
    const wrong = await post('/timetable/check-in', 7, { classId: 1, checkInCode: 'WRONG1' });
    const first = await post('/timetable/check-in', 7, { classId: 1, checkInCode: 'abc234' });
    const second = await post('/timetable/check-in', 7, { classId: 1, checkInCode: 'ABC234' });
    assert.deepEqual([wrong.status, first.status, second.status], [400, 200, 409]);
    assert.doesNotMatch(wrong.body.message, /ABC234/);
    assert.equal(points, 20);
  });

  it('refuses check-in while the class is closed', async () => {
    isOpen = false;
    assert.equal((await post('/timetable/check-in', 7, { classId: 1, checkInCode: 'ABC234' })).status, 409);
    assert.equal(points, 0);
  });

  it('refuses check-in to a unit the student is not enrolled in', async () => {
    isEnrolled = false;
    assert.equal((await post('/timetable/check-in', 7, { classId: 1, checkInCode: 'ABC234' })).status, 403);
    assert.equal(points, 0);
  });

  it('verifies genuine passes and rejects altered or expired ones', async () => {
    const { issuePass } = require('../src/services/campusPass');
    const { token } = (await sendRequest(server, { path: '/pass', as: 7 })).body;
    const verified = await post('/pass/verify', 6, { token });
    const altered = await post('/pass/verify', 6, { token: token.replace('MUSPASS.7.', 'MUSPASS.99.') });
    const expired = await post('/pass/verify', 6, { token: issuePass(7, Date.now() - 3600000).token });
    assert.deepEqual(verified.body.holder, { name: 'Sam Student', studentId: '35000007', role: 'Student' });
    assert.equal(altered.status, 400);
    assert.match(expired.body.message, /expired/);
  });
});
