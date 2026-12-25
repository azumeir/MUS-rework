const crypto = require('crypto');

const { JWT_SECRET } = require('../config/env');

const PASS_TTL_MS = 5 * 60 * 1000;

const sign = (payload) =>
  crypto.createHmac('sha256', `${JWT_SECRET}:campus-pass`).update(payload).digest('hex').slice(0, 20);

const issuePass = (userId, now = Date.now()) => {
  const expiresAt = now + PASS_TTL_MS;
  const payload = `MUSPASS.${userId}.${expiresAt.toString(36)}`;
  return { token: `${payload}.${sign(payload)}`, expiresAt: new Date(expiresAt).toISOString() };
};

const readPass = (token, now = Date.now()) => {
  const match = /^(MUSPASS\.(\d{1,9})\.([0-9a-z]{1,12}))\.([0-9a-f]{20})$/i.exec(String(token || '').trim());
  if (!match) {
    return { error: 'This is not a campus pass.' };
  }

  const [, , userId, expiry, signature] = match;
  const expected = sign(`MUSPASS.${userId}.${expiry.toLowerCase()}`);
  if (!crypto.timingSafeEqual(Buffer.from(signature.toLowerCase()), Buffer.from(expected))) {
    return { error: 'This pass is not genuine.' };
  }
  if (parseInt(expiry, 36) < now) {
    return { error: 'This pass has expired. Ask the holder to refresh it.' };
  }
  return { userId: Number(userId) };
};

module.exports = { issuePass, readPass };
