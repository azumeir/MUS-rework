const jwt = require('jsonwebtoken');

const { JWT_SECRET } = require('../config/env');
const { getPool } = require('../db');

const ADMIN_ROLES = new Set(['admin', 'admin (admin only)', 'master admin']);
const STAFF_ROLES = new Set(['staff', 'staff (admin only)', ...ADMIN_ROLES]);

const normalizeRole = (role) => String(role || '').trim().toLowerCase();
const isAdminRole = (role) => ADMIN_ROLES.has(normalizeRole(role));
const isStaffRole = (role) => STAFF_ROLES.has(normalizeRole(role));

const readUserIdFromRequest = (req) => {
  const [scheme, token] = String(req?.headers?.authorization || '').split(' ');
  if (scheme.toLowerCase() !== 'bearer' || !token) {
    return null;
  }

  try {
    const userId = Number(jwt.verify(token, JWT_SECRET)?.sub);
    return Number.isInteger(userId) && userId > 0 ? userId : null;
  } catch {
    return null;
  }
};

const loadUserFromRequest = async (req) => {
  const userId = readUserIdFromRequest(req);
  if (!userId) {
    return null;
  }

  const { rows } = await getPool().query(
    'SELECT id, role, first_name, last_name, email, student_id FROM users WHERE id = $1',
    [userId]
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  return {
    id: userId,
    role: row.role,
    email: row.email,
    studentId: row.student_id || null,
    name: [row.first_name, row.last_name].filter(Boolean).join(' ') || row.email,
    isStaff: isStaffRole(row.role),
    isAdmin: isAdminRole(row.role)
  };
};

const guard = (isAllowed, deniedMessage) => async (req, res, next) => {
  try {
    const user = await loadUserFromRequest(req);
    if (!user) {
      return res.status(401).json({ message: 'Please sign in to continue.' });
    }
    if (!isAllowed(user)) {
      return res.status(403).json({ message: deniedMessage });
    }
    req.user = user;
    return next();
  } catch (error) {
    console.error('[Auth] Failed to verify access:', error);
    return res.status(500).json({ message: 'Unable to verify access.' });
  }
};

const requireAuth = guard(() => true, '');
const requireStaff = guard((user) => user.isStaff, 'Staff privileges required.');
const requireAdmin = guard((user) => user.isAdmin, 'Administrator privileges required.');

const optionalAuth = async (req, res, next) => {
  try {
    req.user = await loadUserFromRequest(req);
    return next();
  } catch (error) {
    console.error('[Auth] Failed to load the current user:', error);
    return res.status(500).json({ message: 'Unable to verify access.' });
  }
};

module.exports = {
  readUserIdFromRequest,
  optionalAuth,
  requireAuth,
  requireStaff,
  requireAdmin
};
