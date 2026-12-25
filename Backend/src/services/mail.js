const nodemailer = require('nodemailer');
const { readEnv } = require('../config/pool');
const { OTP_EXPIRY_MS } = require('../config/env');
const { isPlaceholderHost } = require('../config/pool');

const createMailTransport = () => {
  let host = readEnv('SMTP_HOST');
  const user = readEnv('SMTP_USER');
  const pass = readEnv('SMTP_PASS');

  if (!host && user?.endsWith('@gmail.com')) {
    host = 'smtp.gmail.com';
  }

  if (host && isPlaceholderHost(host)) {
    console.warn(
      `[Mail] SMTP_HOST is set to placeholder value "${host}". Update .env with your real SMTP server to enable OTP emails.`
    );
    return null;
  }

  const resolvedPort = Number(process.env.SMTP_PORT);
  const port = Number.isFinite(resolvedPort)
    ? resolvedPort
    : host === 'smtp.gmail.com'
    ? 465
    : 587;

  if (!host || !user || !pass) {
    if (host || user || pass) {
      console.warn(
        '[Mail] Partial SMTP configuration detected. OTP emails are disabled until SMTP_HOST, SMTP_USER, and SMTP_PASS are set.'
      );
    } else {
      console.info('[Mail] SMTP credentials not provided. OTP email delivery is disabled.');
    }
    return null;
  }

  const secureEnv = readEnv('SMTP_SECURE')?.toLowerCase();
  const secure = secureEnv ? ['1', 'true', 'yes', 'on'].includes(secureEnv) : port === 465;

  console.log(`[Mail] Initializing mail transport: host=${host}, port=${port}, secure=${secure}`);

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass
    },
    pool: true,
    maxConnections: 5,
    maxMessages: 100,
    connectionTimeout: 8000,
    greetingTimeout: 5000,
    socketTimeout: 12000
  });

  transporter
    .verify()
    .then(() => {
      console.info('[Mail] SMTP transport verified successfully. OTP emails ready to send.');
    })
    .catch((error) => {
      console.warn('[Mail] SMTP transport verification failed:', error.message);
    });

  return transporter;
};

const mailTransport = createMailTransport();
const EMAIL_FROM = readEnv('SMTP_FROM') || readEnv('SMTP_USER');

const sendOtpEmail = async (recipient, code) => {
  if (!mailTransport || !EMAIL_FROM) {
    console.error('[Mail] Email transport not configured. Check your SMTP_* .env settings.');
    throw new Error('Email transport not configured.');
  }

  const subject = 'Your verification code';
  const html = `
    <p>Hello,</p>
    <p>Your one-time password is <strong>${code}</strong>.</p>
    <p>The code expires in ${Math.round(OTP_EXPIRY_MS / 60000)} minute(s). If you did not request this code you can safely ignore this email.</p>
  `;

  console.log(`[Mail] Sending OTP email to ${recipient}...`);

  try {
    await mailTransport.sendMail({
      from: EMAIL_FROM,
      to: recipient,
      subject,
      text: `Your one-time password is ${code}. It expires in ${Math.round(OTP_EXPIRY_MS / 60000)} minute(s).`,
      html
    });

    console.log(`[Mail] OTP email successfully sent to ${recipient}`);
  } catch (err) {
    console.error(`[Mail] Failed to send OTP email to ${recipient}:`, err.message);
    throw err;
  }
};

module.exports = {
  mailTransport,
  EMAIL_FROM,
  sendOtpEmail
};
