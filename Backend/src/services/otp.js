const crypto = require('crypto');
const { OTP_EXPIRY_MS, OTP_EMAIL_COOLDOWN_MS, OTP_IP_COOLDOWN_MS } = require('../config/env');

const MAX_STORE_ENTRIES = 5000;
const MAX_VERIFY_ATTEMPTS = 5;

const otpStore = new Map();
const ipCooldown = new Map();

/**
 * Cryptographically Secure 6-digit OTP Generator
 * Replaces insecure Math.random() with CSPRNG crypto.randomInt
 */
const generateOtp = () => {
  return crypto.randomInt(100000, 1000000).toString();
};

const isOtpExpired = (record, now) => record.expires <= now;
const isIpCooldownOver = (lastRequest, now) => now - lastRequest >= OTP_IP_COOLDOWN_MS;

const makeRoom = (store, isStale, now) => {
  for (const [key, value] of store) {
    if (isStale(value, now)) store.delete(key);
  }
  if (store.size >= MAX_STORE_ENTRIES) {
    const oldest = [...store.keys()].slice(0, Math.ceil(MAX_STORE_ENTRIES * 0.1));
    oldest.forEach((key) => store.delete(key));
  }
};

const createOtpRecord = (
  email,
  { payload = null, purpose = null, expiresInMs = OTP_EXPIRY_MS, now = Date.now() } = {}
) => {
  makeRoom(otpStore, isOtpExpired, now);

  const ttl = Number.isFinite(expiresInMs) && expiresInMs > 0 ? expiresInMs : OTP_EXPIRY_MS;
  const code = generateOtp();
  const expiresAt = now + ttl;
  const record = {
    code,
    expires: expiresAt,
    expiresAt,
    lastRequest: now,
    attempts: 0,
    maxAttempts: MAX_VERIFY_ATTEMPTS,
    payload,
    purpose,
    ttl
  };
  otpStore.set(email, record);
  return record;
};

const getOtpRecord = (email) => otpStore.get(email) || null;

const deleteOtpRecord = (email) => otpStore.delete(email);

/**
 * Records a verification attempt and locks out / deletes the record if threshold is reached
 */
const recordFailedAttempt = (email) => {
  const record = otpStore.get(email);
  if (!record) return { locked: false, remainingAttempts: 0 };

  record.attempts = (record.attempts || 0) + 1;
  const remaining = Math.max(0, MAX_VERIFY_ATTEMPTS - record.attempts);

  if (record.attempts >= MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(email);
    return { locked: true, remainingAttempts: 0 };
  }

  return { locked: false, remainingAttempts: remaining };
};

const consumeOtpPayload = (email) => {
  const record = otpStore.get(email);
  if (!record) {
    return null;
  }
  otpStore.delete(email);
  return record.payload ?? null;
};

const isEmailOnCooldown = (email, now = Date.now()) => {
  const record = getOtpRecord(email);
  return record ? now - record.lastRequest < OTP_EMAIL_COOLDOWN_MS : false;
};

const getIpLastRequest = (ip) => {
  if (!ip) return null;
  const lastRequest = ipCooldown.get(ip);
  return typeof lastRequest === 'number' ? lastRequest : null;
};

const isIpOnCooldown = (ip, now = Date.now()) => {
  const lastRequest = getIpLastRequest(ip);
  return typeof lastRequest === 'number' ? now - lastRequest < OTP_IP_COOLDOWN_MS : false;
};

const recordIpRequest = (ip, now = Date.now()) => {
  if (!ip) return;
  makeRoom(ipCooldown, isIpCooldownOver, now);
  ipCooldown.set(ip, now);
};

module.exports = {
  createOtpRecord,
  getOtpRecord,
  deleteOtpRecord,
  recordFailedAttempt,
  consumeOtpPayload,
  isEmailOnCooldown,
  isIpOnCooldown,
  recordIpRequest,
  getIpLastRequest,
  MAX_VERIFY_ATTEMPTS
};
