const fs = require('fs');
const path = require('path');

const rootEnv = path.resolve(__dirname, '../../../.env');
const localEnv = path.resolve(__dirname, '../../.env');

if (fs.existsSync(rootEnv)) {
  require('dotenv').config({ path: rootEnv });
} else if (fs.existsSync(localEnv)) {
  require('dotenv').config({ path: localEnv });
} else {
  require('dotenv').config();
}

const readEnv = (key) => {
  const value = process.env[key];
  return typeof value === 'string' ? value.trim() : '';
};

const parsePositiveNumber = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const OTP_EXPIRY_MS = parsePositiveNumber(process.env.OTP_EXPIRY_MS, 5 * 60 * 1000);
const OTP_EMAIL_COOLDOWN_MS = parsePositiveNumber(process.env.OTP_EMAIL_COOLDOWN_MS, 2 * 60 * 1000);
const OTP_IP_COOLDOWN_MS = parsePositiveNumber(process.env.OTP_IP_COOLDOWN_MS, 2 * 60 * 1000);

const PORT = parsePositiveNumber(process.env.PORT, 3000);
const JWT_SECRET = readEnv('JWT_SECRET') || 'change-me-in-production';
if (process.env.NODE_ENV === 'production' && JWT_SECRET === 'change-me-in-production') {
  throw new Error('JWT_SECRET must be set in production.');
}

const AI_HUB_URL    = readEnv('AI_HUB_URL') || 'http://localhost:8020';
const AI_TIMEOUT_MS = parsePositiveNumber(process.env.AI_TIMEOUT_MS, 12_000);

module.exports = {
  readEnv,
  parsePositiveNumber,
  OTP_EXPIRY_MS,
  OTP_EMAIL_COOLDOWN_MS,
  OTP_IP_COOLDOWN_MS,
  PORT,
  JWT_SECRET,
  AI_HUB_URL,
  AI_TIMEOUT_MS,
};
