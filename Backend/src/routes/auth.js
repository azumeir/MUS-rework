const express = require('express');
const jwt = require('jsonwebtoken');

const { getPool } = require('../db');
const { hashPassword, comparePassword } = require('../services/hash');
const { mailTransport, EMAIL_FROM, sendOtpEmail } = require('../services/mail');
const {
  createOtpRecord,
  getOtpRecord,
  deleteOtpRecord,
  recordFailedAttempt,
  isEmailOnCooldown,
  isIpOnCooldown,
  recordIpRequest,
  getIpLastRequest
} = require('../services/otp');
const {
  loginLimiter,
  otpDispatchLimiter,
  registerLimiter,
  verifyOtpLimiter
} = require('../middleware/rateLimit');
const { JWT_SECRET, OTP_EMAIL_COOLDOWN_MS, OTP_IP_COOLDOWN_MS } = require('../config/env');

const router = express.Router();

const sanitizeEmail = (email = '') => email.trim().toLowerCase();
const trimOrEmpty = (value) => (typeof value === 'string' ? value.trim() : '');
const toNullable = (value) => {
  const trimmed = trimOrEmpty(value);
  return trimmed.length > 0 ? trimmed : null;
};

const STUDENT_ROLE = 'student';
const STUDENT_EMAIL_DOMAIN = 'murdoch.edu.au';
const DEFAULT_REDIRECT_PATH = '/dashboard';
const ROLE_REDIRECTS = {
  student: '/dashboard',
  'guest / visitor': '/guest',
  guest: '/guest',
  staff: '/staff/dashboard',
  'staff (admin only)': '/staff/dashboard',
  admin: '/admin/dashboard',
  'admin (admin only)': '/admin/dashboard'
};

const respondWithError = (res, statusCode, message) => {
  res.status(statusCode).json({ success: false, message });
};

const getClientIp = (req) => {
  return req.ip || req.socket?.remoteAddress || '127.0.0.1';
};

const queryOne = async (sql, params = []) => {
  const result = await getPool().query(sql, params);
  return result.rows[0] || null;
};

const logUserLogin = async ({ userId, ipAddress, userAgent }) => {
  if (!userId) {
    return;
  }

  try {
    await getPool().query(
      `INSERT INTO user_login_history (user_id, ip_address, user_agent)
       VALUES ($1, $2, $3)`,
      [userId, toNullable(ipAddress), toNullable(userAgent)]
    );
  } catch (error) {
    console.error('Failed to record user login history:', error);
  }
};

const { generateIdNumberForRole } = require('../services/idGenerator');
const { PASSWORD_RULE, isStrongPassword } = require('../utils/password');

const makeOfficialEmail = (studentId) => `${studentId}@${STUDENT_EMAIL_DOMAIN}`;

router.post('/register', registerLimiter, async (req, res) => {
  const {
    role,
    firstName = '',
    lastName = '',
    personalEmail,
    officialEmail,
    studentId = '',
    phone = '',
    password,
    confirmPassword
  } = req.body || {};

  if (!role || typeof role !== 'string' || !role.trim()) {
    return respondWithError(res, 400, 'Please select a valid role.');
  }

  const trimmedRole = trimOrEmpty(role);
  const normalizedRole = trimmedRole.toLowerCase();

  const ALLOWED_PUBLIC_ROLES = ['student', 'guest', 'guest / visitor'];
  if (!ALLOWED_PUBLIC_ROLES.includes(normalizedRole)) {
    return respondWithError(res, 403, 'Administrative accounts cannot be created via public registration. Contact a portal administrator.');
  }

  let canonicalPublicRole = 'Student';
  if (normalizedRole.includes('guest')) {
    canonicalPublicRole = 'Guest';
  }

  if (!personalEmail || typeof personalEmail !== 'string') {
    return respondWithError(res, 400, 'Personal email is required.');
  }

  const normalizedPersonalEmail = sanitizeEmail(personalEmail);
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(normalizedPersonalEmail)) {
    return respondWithError(res, 400, 'Please enter a valid personal email address.');
  }

  const ipAddress = getClientIp(req);
  const now = Date.now();

  if (isIpOnCooldown(ipAddress, now)) {
    const lastRequest = getIpLastRequest(ipAddress);
    const remainingMs = lastRequest ? OTP_IP_COOLDOWN_MS - (now - lastRequest) : OTP_IP_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(
      res,
      429,
      `Too many registration requests from this network. Please wait ${remaining} seconds.`
    );
  }

  if (isEmailOnCooldown(normalizedPersonalEmail, now)) {
    const previousRequest = getOtpRecord(normalizedPersonalEmail);
    const remainingMs = previousRequest
      ? OTP_EMAIL_COOLDOWN_MS - (now - previousRequest.lastRequest)
      : OTP_EMAIL_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(
      res,
      429,
      `A verification code was recently sent to this email. Please wait ${remaining} seconds before requesting another.`
    );
  }

  const hasOfficialEmail = typeof officialEmail === 'string' && officialEmail.trim().length > 0;
  let normalizedOfficialEmail = hasOfficialEmail ? sanitizeEmail(officialEmail) : null;
  if (normalizedOfficialEmail && !emailPattern.test(normalizedOfficialEmail)) {
    return respondWithError(res, 400, 'Please enter a valid Murdoch email address.');
  }

  let canonicalStudentId = null;

  if (normalizedRole === STUDENT_ROLE) {
  } else {
    const trimmedStudentId = trimOrEmpty(studentId);
    canonicalStudentId = trimmedStudentId || null;

    if (!normalizedOfficialEmail) {
      normalizedOfficialEmail = normalizedPersonalEmail;
    }
  }

  if (!normalizedOfficialEmail) {
    normalizedOfficialEmail = null;
  }

  const trimmedPhone = trimOrEmpty(phone);
  if (!trimmedPhone) {
    return respondWithError(res, 400, 'Phone number is required.');
  }

  /* Singapore (+65) registration only */
  if (trimmedPhone.startsWith('+') && !trimmedPhone.startsWith('+65')) {
    return respondWithError(
      res,
      400,
      'Registration is restricted to Singapore (+65) phone numbers only.'
    );
  }

  const rawDigits = trimmedPhone.replace(/\D/g, '');
  let sgLocalDigits = '';
  if (trimmedPhone.startsWith('+65')) {
    sgLocalDigits = trimmedPhone.slice(3).replace(/\D/g, '');
  } else if (rawDigits.startsWith('65') && rawDigits.length === 10) {
    sgLocalDigits = rawDigits.slice(2);
  } else {
    sgLocalDigits = rawDigits;
  }

  if (trimmedPhone.startsWith('0')) {
    return respondWithError(
      res,
      400,
      'Singapore phone numbers do not start with 0. Please enter an 8-digit Singapore number.'
    );
  }

  if (sgLocalDigits.length !== 8) {
    return respondWithError(
      res,
      400,
      'Registration is only available for Singapore phone numbers (+65 followed by 8 digits).'
    );
  }

  if (!/^[689]/.test(sgLocalDigits)) {
    return respondWithError(
      res,
      400,
      'Please enter a valid Singapore phone number starting with 8, 9, or 6.'
    );
  }

  const canonicalPhone = `+65 ${sgLocalDigits.slice(0, 4)} ${sgLocalDigits.slice(4)}`;

  if (!isStrongPassword(password)) {
    return respondWithError(res, 400, PASSWORD_RULE);
  }

  if (confirmPassword !== undefined && password !== confirmPassword) {
    return respondWithError(res, 400, 'Passwords do not match.');
  }

  try {
    if (!mailTransport || !EMAIL_FROM) {
      return respondWithError(
        res,
        503,
        'Email delivery is not configured. Registration cannot proceed until verification emails can be sent.'
      );
    }

    const conflict = await queryOne(
      'SELECT email, personal_email FROM users WHERE personal_email = $1 OR email = $2',
      [normalizedPersonalEmail, normalizedOfficialEmail]
    );
    if (conflict) {
      const conflictOfficial = sanitizeEmail(conflict.email || '');
      const conflictPersonal = sanitizeEmail(conflict.personal_email || '');
      if (conflictPersonal && conflictPersonal === normalizedPersonalEmail) {
        return respondWithError(res, 409, 'An account with this personal email already exists.');
      }
      if (
        normalizedOfficialEmail &&
        conflictOfficial &&
        conflictOfficial === normalizedOfficialEmail
      ) {
        return respondWithError(res, 409, 'An account with this Murdoch email already exists.');
      }
      return respondWithError(res, 409, 'An account with these details already exists.');
    }

    const passwordHash = await hashPassword(password);
    const pendingRegistration = {
      role: canonicalPublicRole,
      firstName: toNullable(firstName),
      lastName: toNullable(lastName),
      personalEmail: normalizedPersonalEmail,
      officialEmail: normalizedOfficialEmail,
      studentId: canonicalStudentId,
      phone: canonicalPhone,
      passwordHash
    };

    const now = Date.now();
    const { code } = createOtpRecord(normalizedPersonalEmail, {
      payload: pendingRegistration,
      purpose: 'registration',
      now
    });

    try {
      await sendOtpEmail(normalizedPersonalEmail, code);
      if (ipAddress) {
        recordIpRequest(ipAddress, now);
      }
    } catch (error) {
      deleteOtpRecord(normalizedPersonalEmail);
      console.error('Failed to send OTP after registration:', error);
      return respondWithError(
        res,
        502,
        'We could not send the verification email. Please try again later.'
      );
    }

    res.status(202).json({
      success: true,
      message: `Registration received. We've emailed a verification code to ${normalizedPersonalEmail}.`,
      otp: {
        sent: true,
        message: 'A verification code has been emailed to you. It expires in a few minutes.'
      }
    });
  } catch (error) {
    if (error?.code === '23505') {
      switch (error?.constraint) {
        case 'users_email_key':
          return respondWithError(res, 409, 'An account with this Murdoch email already exists.');
        case 'users_personal_email_uniq':
          return respondWithError(res, 409, 'An account with this personal email already exists.');
        case 'users_student_id_uniq':
          return respondWithError(res, 409, 'An account with this Student ID already exists.');
        default:
          return respondWithError(res, 409, 'An account with these details already exists.');
      }
    }
    console.error('Error registering user:', error);
    respondWithError(res, 500, 'An unexpected error occurred while creating the account.');
  }
});

router.post('/request-otp', otpDispatchLimiter, async (req, res) => {
  const { email } = req.body || {};

  if (!email || typeof email !== 'string') {
    return respondWithError(res, 400, 'Email is required.');
  }

  if (!mailTransport || !EMAIL_FROM) {
    return respondWithError(res, 503, 'Email delivery is not configured. Please try again later.');
  }

  const normalizedEmail = sanitizeEmail(email);
  const ipAddress = getClientIp(req);
  const now = Date.now();

  if (isIpOnCooldown(ipAddress, now)) {
    const lastRequest = getIpLastRequest(ipAddress);
    const remainingMs = lastRequest ? OTP_IP_COOLDOWN_MS - (now - lastRequest) : OTP_IP_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(
      res,
      429,
      `Too many OTP requests from this network. Please wait ${remaining} seconds.`
    );
  }

  if (isEmailOnCooldown(normalizedEmail, now)) {
    const previousRequest = getOtpRecord(normalizedEmail);
    const remainingMs = previousRequest
      ? OTP_EMAIL_COOLDOWN_MS - (now - previousRequest.lastRequest)
      : OTP_EMAIL_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(res, 429, `Please wait ${remaining} seconds before requesting another code.`);
  }

  try {
    const user = await queryOne(
      'SELECT id, email, personal_email FROM users WHERE email = $1 OR personal_email = $1',
      [normalizedEmail]
    );

    if (!user) {
      return respondWithError(res, 404, 'No account was found for this email. Please register first.');
    }

    const otpTargetEmail = sanitizeEmail(user.personal_email || normalizedEmail);

    const { code } = createOtpRecord(otpTargetEmail, { now, purpose: 'login' });

    if (ipAddress) {
      recordIpRequest(ipAddress, now);
    }

    try {
      await sendOtpEmail(otpTargetEmail, code);
    } catch (error) {
      deleteOtpRecord(otpTargetEmail);
      console.error('Failed to send OTP email:', error);
      return respondWithError(res, 502, 'We could not send the verification email. Please try again later.');
    }

    res.json({
      success: true,
      message: 'A verification code has been sent to your email.',
      otpEmailForVerification: otpTargetEmail,
      retryAfterSeconds: Math.ceil(OTP_EMAIL_COOLDOWN_MS / 1000)
    });
  } catch (error) {
    console.error('Error requesting OTP:', error);
    respondWithError(res, 500, 'An unexpected error occurred while generating the code.');
  }
});

router.post('/forgot-password', otpDispatchLimiter, async (req, res) => {
  const { email } = req.body || {};

  if (!email || typeof email !== 'string') {
    return respondWithError(res, 400, 'Email is required.');
  }

  if (!mailTransport || !EMAIL_FROM) {
    return respondWithError(
      res,
      503,
      'Email delivery is not configured. Password reset codes cannot be sent at this time.'
    );
  }

  const normalizedEmail = sanitizeEmail(email);
  const ipAddress = getClientIp(req);
  const now = Date.now();

  if (isIpOnCooldown(ipAddress, now)) {
    const lastRequest = getIpLastRequest(ipAddress);
    const remainingMs = lastRequest ? OTP_IP_COOLDOWN_MS - (now - lastRequest) : OTP_IP_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(
      res,
      429,
      `Too many reset attempts from this network. Please wait ${remaining} seconds before trying again.`
    );
  }

  if (isEmailOnCooldown(normalizedEmail, now)) {
    const previousRequest = getOtpRecord(normalizedEmail);
    const remainingMs = previousRequest
      ? OTP_EMAIL_COOLDOWN_MS - (now - previousRequest.lastRequest)
      : OTP_EMAIL_COOLDOWN_MS;
    const remaining = Math.max(Math.ceil(remainingMs / 1000), 1);
    return respondWithError(
      res,
      429,
      `Please wait ${remaining} seconds before requesting another reset code.`
    );
  }

  try {
    const user = await queryOne('SELECT id, personal_email FROM users WHERE email = $1 OR personal_email = $1', [normalizedEmail]);

    if (!user) {
      if (ipAddress) {
        recordIpRequest(ipAddress, now);
      }
      return res.json({
        success: true,
        message: 'If an account matches this email, a verification code has been dispatched.'
      });
    }

    const target = sanitizeEmail(user.personal_email || normalizedEmail);
    if (isEmailOnCooldown(target, now)) {
      return respondWithError(res, 429, 'A reset code was sent recently. Please wait before requesting another one.');
    }

    const { code } = createOtpRecord(target, {
      now,
      purpose: 'password-reset',
      payload: { userId: user.id }
    });

    if (ipAddress) {
      recordIpRequest(ipAddress, now);
    }

    try {
      await sendOtpEmail(target, code);
    } catch (error) {
      deleteOtpRecord(target);
      console.error('Failed to send password reset OTP:', error);
      return respondWithError(
        res,
        502,
        'We could not send the password reset email. Please try again later.'
      );
    }

    res.json({
      success: true,
      message: 'A password reset code has been sent to your email. It expires in a few minutes.'
    });
  } catch (error) {
    console.error('Error generating password reset OTP:', error);
    respondWithError(res, 500, 'An unexpected error occurred while generating the reset code.');
  }
});

router.post('/reset-password', verifyOtpLimiter, async (req, res) => {
  const { email, code, newPassword, confirmPassword } = req.body || {};

  if (!email || typeof email !== 'string') {
    return respondWithError(res, 400, 'Email is required.');
  }

  if (!code || typeof code !== 'string') {
    return respondWithError(res, 400, 'Reset code is required.');
  }

  if (!newPassword || typeof newPassword !== 'string') {
    return respondWithError(res, 400, 'New password is required.');
  }

  if (!isStrongPassword(newPassword)) {
    return respondWithError(res, 400, PASSWORD_RULE);
  }

  if (confirmPassword !== undefined && newPassword !== confirmPassword) {
    return respondWithError(res, 400, 'New password and confirmation do not match.');
  }

  const normalizedEmail = sanitizeEmail(email);
  const sanitizedCode = code.trim();
  let otpKey = normalizedEmail;
  try {
    const account = await queryOne('SELECT personal_email FROM users WHERE email = $1 OR personal_email = $1', [normalizedEmail]);
    otpKey = sanitizeEmail(account?.personal_email || normalizedEmail);
  } catch (error) {
    console.error('Error resolving password reset account:', error);
    return respondWithError(res, 500, 'An unexpected error occurred while resetting the password.');
  }
  const record = getOtpRecord(otpKey);

  if (!record || record.purpose !== 'password-reset') {
    return respondWithError(res, 400, 'No password reset code has been requested for this email.');
  }

  if (record.expires < Date.now()) {
    deleteOtpRecord(otpKey);
    return respondWithError(res, 400, 'That reset code has expired. Please request a new one.');
  }

  if (record.code !== sanitizedCode) {
    const { locked, remainingAttempts } = recordFailedAttempt(otpKey);
    if (locked) {
      return respondWithError(
        res,
        429,
        'Too many invalid reset attempts. This reset code has been invalidated for security. Please request a new one.'
      );
    }
    return respondWithError(
      res,
      400,
      `Invalid reset code. ${remainingAttempts} attempt(s) remaining.`
    );
  }

  try {
    const user = await queryOne('SELECT id FROM users WHERE email = $1 OR personal_email = $1', [normalizedEmail]);

    if (!user) {
      deleteOtpRecord(otpKey);
      return respondWithError(res, 404, 'No account found for this email.');
    }

    if (record.payload && record.payload.userId && record.payload.userId !== user.id) {
      deleteOtpRecord(otpKey);
      return respondWithError(res, 400, 'The reset code is no longer valid. Please request a new one.');
    }

    const passwordHash = await hashPassword(newPassword);
    const updateResult = await getPool().query(
      'UPDATE users SET password_hash = $1 WHERE id = $2 RETURNING id',
      [passwordHash, user.id]
    );

    if (updateResult.rowCount === 0) {
      deleteOtpRecord(otpKey);
      return respondWithError(res, 404, 'No account found for this email.');
    }

    deleteOtpRecord(otpKey);

    res.json({
      success: true,
      message: 'Your password has been reset successfully. You can now sign in with your new password.'
    });
  } catch (error) {
    console.error('Error resetting password:', error);
    respondWithError(res, 500, 'An unexpected error occurred while resetting the password.');
  }
});

router.post('/verify-otp', verifyOtpLimiter, async (req, res) => {
  const { email, code } = req.body || {};

  if (!email || typeof email !== 'string' || !code || typeof code !== 'string') {
    return respondWithError(res, 400, 'Email and code are required.');
  }

  const normalizedEmail = sanitizeEmail(email);
  const sanitizedCode = code.trim();

  const record = getOtpRecord(normalizedEmail);
  if (!record) {
    return respondWithError(res, 400, 'No code has been requested for this email yet.');
  }

  if (record.expires < Date.now()) {
    deleteOtpRecord(normalizedEmail);
    return respondWithError(res, 400, 'That code has expired. Please request a new one.');
  }

  if (record.code !== sanitizedCode) {
    const { locked, remainingAttempts } = recordFailedAttempt(normalizedEmail);
    if (locked) {
      return respondWithError(
        res,
        429,
        'Too many invalid verification attempts. This code has been invalidated for security. Please request a new code.'
      );
    }
    return respondWithError(
      res,
      400,
      `Invalid code. ${remainingAttempts} attempt(s) remaining.`
    );
  }

  try {
    if (record.purpose && record.purpose !== 'registration' && record.purpose !== 'login') {
      return respondWithError(res, 400, 'That code cannot be used for account verification.');
    }

    if (!record.payload) {
      const user = await queryOne(
        'SELECT id, role, first_name, last_name, email, personal_email, student_id, phone FROM users WHERE email = $1 OR personal_email = $1',
        [normalizedEmail]
      );



      if (!user) {
        return respondWithError(res, 404, 'No account found for this email.');
      }

      const redirectPath =
        ROLE_REDIRECTS[trimOrEmpty(user.role).toLowerCase()] || DEFAULT_REDIRECT_PATH;

      const ipAddress = getClientIp(req);
      const userAgent = trimOrEmpty(req.headers['user-agent']);

      req.signedInUserId = user.id;
      await logUserLogin({ userId: user.id, ipAddress, userAgent });

      const token = jwt.sign(
        {
          sub: user.id,
          role: user.role,
          email: user.email
        },
        JWT_SECRET,
        { expiresIn: '1h' }
      );

      deleteOtpRecord(normalizedEmail);

      return res.json({
        success: true,
        message: 'Login successful via OTP.',
        token,
        redirectPath,
        user: {
          id: user.id,
          role: user.role,
          firstName: user.first_name || '',
          lastName: user.last_name || '',
          email: user.email,
          personalEmail: user.personal_email || '',
          studentId: user.student_id || '',
          phone: user.phone || ''
        }
      });
    }

    const {
      role: pendingRole,
      firstName: pendingFirstName,
      lastName: pendingLastName,
      personalEmail: pendingPersonalEmail,
      officialEmail: pendingOfficialEmail,
      studentId: pendingStudentId,
      phone: pendingPhone,
      passwordHash
    } = record.payload;

    const normalizedPendingPersonalEmail = sanitizeEmail(pendingPersonalEmail || normalizedEmail);
    let normalizedPendingOfficialEmail = sanitizeEmail(pendingOfficialEmail || '');
    let normalizedStudentId = trimOrEmpty(pendingStudentId) || null;

    if (trimOrEmpty(pendingRole).toLowerCase() === STUDENT_ROLE) {
      if (!normalizedStudentId) {
        normalizedStudentId = await generateIdNumberForRole('Student');
      }
      normalizedPendingOfficialEmail = makeOfficialEmail(normalizedStudentId);
    } else {
      if (!normalizedStudentId) {
        normalizedStudentId = await generateIdNumberForRole(pendingRole);
      }
      if (!normalizedPendingOfficialEmail) normalizedPendingOfficialEmail = normalizedPendingPersonalEmail;
    }

    const conflict = await queryOne(
      'SELECT email, personal_email, student_id FROM users WHERE email = $1 OR personal_email = $2 OR student_id = $3',
      [normalizedPendingOfficialEmail, normalizedPendingPersonalEmail, normalizedStudentId]
    );
    if (conflict) {
      const conflictOfficial = sanitizeEmail(conflict.email || '');
      const conflictPersonal = sanitizeEmail(conflict.personal_email || '');
      const conflictStudentId = trimOrEmpty(conflict.student_id);

      if (conflictOfficial && conflictOfficial === normalizedPendingOfficialEmail) {
        return respondWithError(res, 409, 'An account with this Murdoch email already exists.');
      }
      if (conflictPersonal && conflictPersonal === normalizedPendingPersonalEmail) {
        return respondWithError(res, 409, 'An account with this personal email already exists.');
      }
      if (normalizedStudentId && conflictStudentId && conflictStudentId === normalizedStudentId) {
        return respondWithError(res, 409, 'An account with this Student ID already exists.');
      }
      return respondWithError(res, 409, 'An account with these details already exists.');
    }

    const norm = trimOrEmpty(pendingRole).toLowerCase();
    const verifiedRole = norm.includes('guest') ? 'Guest' : 'Student';

    const insertResult = await getPool().query(
      `INSERT INTO users (role, first_name, last_name, email, personal_email, student_id, phone, password_hash)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, role, first_name, last_name, email, personal_email, student_id, phone`,
      [
        verifiedRole,
        pendingFirstName ?? null,
        pendingLastName ?? null,
        normalizedPendingOfficialEmail,
        normalizedPendingPersonalEmail,
        normalizedStudentId,
        pendingPhone ?? null,
        passwordHash
      ]
    );

    const userRow = insertResult.rows[0];


    const token = jwt.sign(
      {
        sub: userRow.id,
        role: userRow.role,
        email: userRow.email
      },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    const normalizedRole = trimOrEmpty(userRow.role).toLowerCase();
    const redirectPath = ROLE_REDIRECTS[normalizedRole] || DEFAULT_REDIRECT_PATH;
    deleteOtpRecord(normalizedEmail);
        
    await getPool().query(
      `INSERT INTO reward_points (user_id, points)
      VALUES ($1, 0)
      ON CONFLICT (user_id) DO NOTHING`,
      [userRow.id]
    );

    res.json({
      success: true,
      message: 'Account verified successfully.',
      token,
      redirectPath,
      user: {
        id: userRow.id,
        role: userRow.role,
        firstName: userRow.first_name || '',
        lastName: userRow.last_name || '',
        email: userRow.email,
        personalEmail: userRow.personal_email || '',
        studentId: userRow.student_id || '',
        phone: userRow.phone || ''
      }
    });
  } catch (error) {
    if (error?.code === '23505') {
      switch (error?.constraint) {
        case 'users_email_key':
          return respondWithError(res, 409, 'An account with this Murdoch email already exists.');
        case 'users_personal_email_uniq':
          return respondWithError(res, 409, 'An account with this personal email already exists.');
        case 'users_student_id_uniq':
          return respondWithError(res, 409, 'An account with this Student ID already exists.');
        default:
          return respondWithError(res, 409, 'An account with these details already exists.');
      }
    }
    console.error('Error verifying OTP:', error);
    respondWithError(res, 500, 'An unexpected error occurred while verifying the code.');
  }
});

router.post('/login', loginLimiter, async (req, res) => {
  const { email, password } = req.body || {};

  if (!email || typeof email !== 'string') {
    return respondWithError(res, 400, 'Email is required.');
  }

  if (!password || typeof password !== 'string') {
    return respondWithError(res, 400, 'Password is required.');
  }

  const normalizedEmail = sanitizeEmail(email);
  const ipAddress = getClientIp(req);
  const userAgent = trimOrEmpty(req.headers['user-agent']);

  try {
    const user = await queryOne(
      `SELECT id, role, first_name, last_name, email, personal_email, student_id, phone, password_hash
       FROM users
       WHERE LOWER(email) = LOWER($1)
          OR LOWER(personal_email) = LOWER($1)
          OR LOWER(student_id) = LOWER($1)
          OR ($1 = 'demo' AND (LOWER(email) = 'student@murdoch.edu.au' OR LOWER(email) = 'demo@murdoch.edu.au'))`,
      [normalizedEmail]
    );

    if (!user) {
      return respondWithError(res, 401, 'Invalid email or password.');
    }

    const isMatch = await comparePassword(password, user.password_hash);
    if (!isMatch) {
      return respondWithError(res, 401, 'Invalid email or password.');
    }

    req.signedInUserId = user.id;
    await logUserLogin({ userId: user.id, ipAddress, userAgent });

    const token = jwt.sign(
      {
        sub: user.id,
        role: user.role,
        email: user.email
      },
      JWT_SECRET,
      { expiresIn: '1h' }
    );

    const normalizedRole = trimOrEmpty(user.role).toLowerCase();
    const redirectPath = ROLE_REDIRECTS[normalizedRole] || DEFAULT_REDIRECT_PATH;

    res.json({
      success: true,
      message: 'Login successful.',
      token,
      redirectPath,
      user: {
        id: user.id,
        role: user.role,
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        email: user.email,
        personalEmail: user.personal_email || '',
        studentId: user.student_id || '',
        phone: user.phone || ''
      }
    });
  } catch (error) {
    console.error('Error during login:', error);
    respondWithError(res, 500, 'An unexpected error occurred while signing in.');
  }
});



module.exports = router;
