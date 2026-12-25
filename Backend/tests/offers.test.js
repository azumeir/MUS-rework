const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { sendRequest, startServer, stopServer, stubDatabase } = require('./support/helpers');

describe('guild offers', () => {
  let server;
  let claims;
  let activity;

  const isLive = (claim) => !claim.used_at && claim.expires_at > new Date();

  beforeEach(async () => {
    claims = [];
    activity = [];

    stubDatabase(async (text, params) => {
      if (text.includes('INSERT INTO guild_offer_claims')) {
        const claim = {
          user_id: params[0],
          offer_id: params[1],
          code: params[2],
          expires_at: new Date(Date.now() + params[3] * 60000),
          used_at: null
        };
        claims.push(claim);
        return { rowCount: 1, rows: [claim] };
      }
      if (text.includes('UPDATE guild_offer_claims')) {
        const claim = claims.find((row) => row.code === params[0] && isLive(row));
        if (!claim) return { rowCount: 0, rows: [] };
        claim.used_at = new Date();
        return { rowCount: 1, rows: [{ ...claim, first_name: 'Sam', last_name: 'Student', student_id: '35000007' }] };
      }
      if (text.includes('DELETE FROM guild_offer_claims')) {
        claims = claims.filter((row) => row.used_at || row.user_id !== params[0] || row.offer_id !== params[1]);
        return { rowCount: 1, rows: [] };
      }
      if (text.includes('WHERE code = $1')) return { rows: claims.filter((row) => row.code === params[0]) };
      if (text.includes('GROUP BY offer_id')) {
        return { rows: claims.filter((row) => row.used_at).map((row) => ({ offer_id: row.offer_id, used: 1 })) };
      }
      if (text.includes('FROM guild_offer_claims')) {
        return {
          rows: claims
            .filter((row) => row.user_id === params[0] && (params[1] === undefined || row.offer_id === params[1]))
            .filter((row) => row.used_at || isLive(row))
        };
      }
      if (text.includes('INSERT INTO user_attendance_logs')) activity.push(params);
      return null;
    });

    server = await startServer((app) => app.use('/offers', require('../src/routes/offers')));
  });

  afterEach(() => stopServer(server));

  const claim = (as, offerId = 'tavern') => sendRequest(server, { method: 'POST', path: `/offers/${offerId}/claim`, as });
  const redeem = (as, code) => sendRequest(server, { method: 'POST', path: '/offers/redeem', as, body: { code } });
  const tavernFor = async (as) =>
    (await sendRequest(server, { path: '/offers', as })).body.offers.find((offer) => offer.id === 'tavern');

  it('gives a student one code and returns the same one when asked again', async () => {
    const first = await claim(7);
    const second = await claim(7);
    assert.equal(first.status, 200);
    assert.match(first.body.offer.code, /^PERK-[A-Z2-9]{8}$/);
    assert.equal(second.body.offer.code, first.body.offer.code);
    assert.equal((await tavernFor(7)).status, 'active');
    assert.equal((await tavernFor(99)).status, 'available');
  });

  it('lets staff use a code once and tells the student it was used', async () => {
    const { code } = (await claim(7)).body.offer;
    const used = await redeem(6, ` ${code.toLowerCase()} `);
    assert.equal(used.status, 200);
    assert.equal(used.body.student.name, 'Sam Student');
    assert.equal(used.body.offer.discount, '10% off');
    assert.equal((await redeem(6, code)).status, 409);
    assert.equal((await claim(7)).status, 409);
    assert.equal((await tavernFor(7)).status, 'used');
    assert.equal((await tavernFor(6)).usedToday, 1);
    assert.deepEqual(activity, [[7, 'The Tavern', 'Guild offer used (10% off)']]);
  });

  it('refuses expired, cancelled, unknown and malformed codes', async () => {
    const { code: expired } = (await claim(7)).body.offer;
    claims[0].expires_at = new Date(Date.now() - 1000);
    assert.equal((await redeem(6, expired)).status, 410);

    const { code: cancelled } = (await claim(7)).body.offer;
    assert.notEqual(cancelled, expired);
    const afterCancel = await sendRequest(server, { method: 'DELETE', path: '/offers/tavern/claim', as: 7 });
    assert.equal(afterCancel.body.offers.find((offer) => offer.id === 'tavern').status, 'available');
    assert.equal((await redeem(6, cancelled)).status, 404);

    assert.equal((await redeem(6, 'REWD-1-AAAA')).status, 400);
    assert.equal((await redeem(6, { $ne: null })).status, 400);
    assert.equal(activity.length, 0);
  });

  it('keeps claiming for students and redeeming for staff', async () => {
    const { code } = (await claim(7)).body.offer;
    assert.equal((await redeem(7, code)).status, 403);
    assert.equal((await redeem(null, code)).status, 401);
    assert.equal((await claim(6)).status, 403);
    assert.equal((await claim(null)).status, 401);
    assert.equal((await claim(7, 'free-lunch')).status, 404);
  });
});
