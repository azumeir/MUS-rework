const rateLimit = require('express-rate-limit');

/**
 * MUSEngage — Multi-Tier DDoS & Rate Limiting Suite
 * Provides targeted protection for authentication, OTP dispatch, and API endpoints.
 */

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skipSuccessfulRequests: true,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many wrong passwords from this network. Please wait 15 minutes before trying again.'
  }
});

const otpDispatchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification codes requested from this network. Please wait 15 minutes to prevent email spam.'
  }
});

const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 6,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many account registrations attempted from this network. Please try again in an hour.'
  }
});

const verifyOtpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many verification code attempts. Please wait 15 minutes.'
  }
});

const postLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Posting rate limit reached. Please wait before creating another community post.'
  },
  skip: (req) => req.method !== 'POST'
});

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please slow down.' },
  skip: (req) => req.method === 'GET'
});

module.exports = {
  limiter,
  loginLimiter,
  otpDispatchLimiter,
  registerLimiter,
  verifyOtpLimiter,
  postLimiter
};
