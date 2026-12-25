const crypto = require('crypto');

const { recordActivity, withTransaction, RequestError } = require('./activity');
const { CAMPUS_TIME_ZONE } = require('../utils/campusTime');

const CODE_MINUTES = 15;
const CODE_LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const CODE_PATTERN = /^PERK-[A-Z0-9]{8}$/;
const IS_TODAY = `(used_at AT TIME ZONE '${CAMPUS_TIME_ZONE}')::DATE = (NOW() AT TIME ZONE '${CAMPUS_TIME_ZONE}')::DATE`;

const OFFERS = [
  { id: 'courtyard-cafe', name: 'Courtyard Cafe', location: 'Student Hub', discount: '10% off', detail: 'Hot drinks, cold brew and bakery items.' },
  { id: 'tavern', name: 'The Tavern', location: 'Bush Court', discount: '10% off', detail: 'Weekly lunch specials, burgers, fries and soft drinks.' },
  { id: 'sir-walters', name: "Sir Walter's Cafe", location: 'Library, Level 1', discount: '10% off', detail: 'Paninis, teas and smoothies.' },
  { id: 'guild-events', name: 'Guild events', location: 'Campus wide', discount: 'Member price', detail: 'Trivia nights, club mixers and outdoor cinema.' }
];

const findOffer = (id) => OFFERS.find((offer) => offer.id === id);

const newCode = () =>
  `PERK-${Array.from({ length: 8 }, () => CODE_LETTERS[crypto.randomInt(CODE_LETTERS.length)]).join('')}`;

const canClaim = (user) => !user.isStaff && !/guest/i.test(user.role);

const requireClaimant = (user) => {
  if (!canClaim(user)) throw new RequestError(403, 'Guild offers are for students.');
};

const listForStudent = async (db, user) => {
  const { rows } = await db.query(
    `SELECT offer_id, code, expires_at, used_at
       FROM guild_offer_claims
      WHERE user_id = $1 AND ((used_at IS NULL AND expires_at > NOW()) OR ${IS_TODAY})`,
    [user.id]
  );
  return OFFERS.map((offer) => {
    const claims = rows.filter((row) => row.offer_id === offer.id);
    const used = claims.find((row) => row.used_at);
    if (used) return { ...offer, status: 'used', usedAt: used.used_at };
    if (claims[0]) return { ...offer, status: 'active', code: claims[0].code, expiresAt: claims[0].expires_at };
    return { ...offer, status: canClaim(user) ? 'available' : 'unavailable' };
  });
};

const listForStaff = async (db) => {
  const { rows } = await db.query(
    `SELECT offer_id, COUNT(*)::INT AS used FROM guild_offer_claims WHERE ${IS_TODAY} GROUP BY offer_id`
  );
  return OFFERS.map((offer) => ({
    ...offer,
    status: 'staff',
    usedToday: rows.find((row) => row.offer_id === offer.id)?.used ?? 0
  }));
};

const listOffers = (db, user) => (user.isStaff ? listForStaff(db) : listForStudent(db, user));

const claimOffer = (pool, user, offerId) => {
  requireClaimant(user);
  const offer = findOffer(offerId);
  if (!offer) throw new RequestError(404, 'That offer is no longer available.');

  return withTransaction(pool, async (client) => {
    await client.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [user.id]);
    const { rows } = await client.query(
      `SELECT code, expires_at, used_at
         FROM guild_offer_claims
        WHERE user_id = $1 AND offer_id = $2 AND ((used_at IS NULL AND expires_at > NOW()) OR ${IS_TODAY})
        ORDER BY used_at NULLS LAST
        LIMIT 1`,
      [user.id, offer.id]
    );
    if (rows[0]?.used_at) {
      throw new RequestError(409, `You have already used the ${offer.name} offer today. It is available again tomorrow.`);
    }
    if (rows[0]) return { ...offer, status: 'active', code: rows[0].code, expiresAt: rows[0].expires_at };

    const created = await client.query(
      `INSERT INTO guild_offer_claims (user_id, offer_id, code, expires_at)
       VALUES ($1, $2, $3, NOW() + make_interval(mins => $4))
       RETURNING code, expires_at`,
      [user.id, offer.id, newCode(), CODE_MINUTES]
    );
    return { ...offer, status: 'active', code: created.rows[0].code, expiresAt: created.rows[0].expires_at };
  });
};

const cancelOffer = async (db, user, offerId) => {
  await db.query('DELETE FROM guild_offer_claims WHERE user_id = $1 AND offer_id = $2 AND used_at IS NULL', [
    user.id,
    offerId
  ]);
};

const redeemOffer = (pool, staff, rawCode) => {
  const code = String(rawCode ?? '').trim().toUpperCase();
  if (!CODE_PATTERN.test(code)) throw new RequestError(400, 'This is not a Guild offer code.');

  return withTransaction(pool, async (client) => {
    const { rows } = await client.query(
      `UPDATE guild_offer_claims AS c
          SET used_at = NOW(), used_by = $2
         FROM users AS u
        WHERE c.code = $1 AND c.used_at IS NULL AND c.expires_at > NOW() AND u.id = c.user_id
        RETURNING c.user_id, c.offer_id, u.first_name, u.last_name, u.email, u.student_id`,
      [code, staff.id]
    );
    const claim = rows[0];
    if (!claim) {
      const existing = await client.query('SELECT used_at FROM guild_offer_claims WHERE code = $1', [code]);
      if (!existing.rows[0]) throw new RequestError(404, 'This offer code was not found. It may have been cancelled.');
      if (existing.rows[0].used_at) throw new RequestError(409, 'This offer code has already been used.');
      throw new RequestError(410, 'This offer code has expired. Ask the student to get a new one.');
    }

    const offer = findOffer(claim.offer_id);
    if (!offer) throw new RequestError(410, 'That offer is no longer available.');
    await recordActivity(client, claim.user_id, offer.name, `Guild offer used (${offer.discount})`);
    return {
      offer,
      student: {
        name: [claim.first_name, claim.last_name].filter(Boolean).join(' ') || claim.email,
        studentId: claim.student_id
      }
    };
  });
};

module.exports = { listOffers, claimOffer, cancelOffer, redeemOffer };
