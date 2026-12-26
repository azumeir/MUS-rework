const express = require('express');
const { getPool } = require('../db');
const router = express.Router();
const { requireAuth, requireAdmin } = require('../utils/auth');
const { hashPassword } = require('../services/hash');
const { PASSWORD_RULE, isStrongPassword } = require('../utils/password');
const { generateIdNumberForRole } = require('../services/idGenerator');
const { resetSandboxToBaseline, isSandboxResetEnabled } = require('../services/sandboxReset');

const ROLES = new Map(['Student', 'Staff', 'Admin', 'Guest'].map((role) => [role.toLowerCase(), role]));
const toRole = (value) => ROLES.get(String(value || '').trim().toLowerCase()) || null;

const DETAIL_LIMITS = { firstName: 100, lastName: 100, phone: 30, personalEmail: 254, studentId: 40 };
const DETAILS_RULE = 'Names can have up to 100 characters and phone numbers up to 30.';
const hasInvalidDetails = (body = {}) =>
  Object.entries(DETAIL_LIMITS).some(
    ([key, limit]) => body[key] !== undefined && (typeof body[key] !== 'string' || body[key].length > limit)
  );

const readTargetId = (req, res, next) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ success: false, message: 'Invalid user ID.' });
  }
  req.targetId = id;
  return next();
};

const pad = (n) => String(n).padStart(2, '0');
const formatDateTime = (val) => {
  if (!val) return null;
  const d = new Date(val);
  if (isNaN(d.getTime())) return String(val);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}:${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

router.get('/', requireAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const result = await pool.query(`
      SELECT 
        id,
        role,
        first_name,
        last_name,
        email,
        personal_email,
        student_id,
        phone,
        created_at,
        updated_at
      FROM users
      ORDER BY created_at DESC
    `);

    const users = result.rows;
    const stats = {
      totalUsers: users.length,
      activeStaff: users.filter(u => (u.role || '').toLowerCase() === 'staff').length,
      studentAccounts: users.filter(u => (u.role || '').toLowerCase() === 'student').length,
      guestAccounts: users.filter(u => (u.role || '').toLowerCase() === 'guest').length,
      adminAccounts: users.filter(u => (u.role || '').toLowerCase() === 'admin').length
    };

    res.json({
      success: true,
      stats,
      users: users.map(u => ({
        id: u.id,
        email: u.email,
        name: `${u.first_name} ${u.last_name}`,
        firstName: u.first_name,
        lastName: u.last_name,
        role: u.role,
        studentId: u.student_id,
        phone: u.phone,
        personalEmail: u.personal_email,
        joinDate: formatDateTime(u.created_at),
        lastUpdated: formatDateTime(u.updated_at)
      }))
    });
  } catch (error) {
    console.error('Error fetching users:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch users'
    });
  }
});

router.post('/', requireAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const { firstName, lastName, email, role, phone, password, studentId } = req.body || {};
    if (typeof email !== 'string' || !email.trim() || typeof password !== 'string' || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }
    if (!isStrongPassword(password)) {
      return res.status(400).json({ success: false, message: PASSWORD_RULE });
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      return res.status(400).json({ success: false, message: 'Enter a full email address, such as name@example.com.' });
    }
    if (hasInvalidDetails(req.body)) {
      return res.status(400).json({ success: false, message: DETAILS_RULE });
    }
    const assignedRole = toRole(role);
    if (!assignedRole) {
      return res.status(400).json({ success: false, message: 'Role must be Student, Staff, Admin or Guest.' });
    }
    const passwordHash = await hashPassword(password);
    const normalizedEmail = email.trim().toLowerCase();
    const finalStudentId = (studentId || req.body?.student_id || '').trim() || await generateIdNumberForRole(assignedRole);
    const result = await pool.query(
      `INSERT INTO users (first_name, last_name, email, personal_email, role, phone, student_id, password_hash, created_at, updated_at)
       VALUES ($1, $2, $3, $3, $4, $5, $6, $7, NOW(), NOW())
       RETURNING id, role, first_name, last_name, email, phone, student_id, created_at`,
      [firstName || '', lastName || '', normalizedEmail, assignedRole, phone || '', finalStudentId, passwordHash]
    );
    const user = result.rows[0];
    res.status(201).json({
      success: true,
      message: `${assignedRole} account created successfully.`,
      user: {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`.trim() || user.email,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        role: user.role,
        phone: user.phone,
        studentId: user.student_id,
        joinDate: formatDateTime(user.created_at)
      }
    });
  } catch (error) {
    if (error?.code === '23505') {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }
    console.error('Error creating user by admin:', error);
    res.status(500).json({ success: false, message: 'Failed to create user.' });
  }
});

router.post('/reset-sandbox', requireAdmin, async (_req, res) => {
  if (!isSandboxResetEnabled()) {
    return res.status(403).json({
      success: false,
      message: 'Sandbox reset is turned off. Set ENABLE_SANDBOX_RESET=true on a demo deployment to use it.'
    });
  }

  try {
    const result = await resetSandboxToBaseline();
    return res.json({ success: true, message: 'The demo data was reset.', result });
  } catch {
    return res.status(500).json({ success: false, message: 'Sandbox reset failed.' });
  }
});

router.get('/search', requireAdmin, async (req, res) => {
  const pool = getPool();
  try {
    const { q } = req.query;
    
    if (!q) {
      return res.status(400).json({ 
        success: false, 
        message: 'Search query is required' 
      });
    }

    const result = await pool.query(`
      SELECT 
        id,
        role,
        first_name,
        last_name,
        email,
        personal_email,
        student_id,
        phone,
        created_at,
        updated_at
      FROM users
      WHERE 
        LOWER(email) LIKE LOWER($1) OR
        LOWER(first_name) LIKE LOWER($1) OR
        LOWER(last_name) LIKE LOWER($1) OR
        LOWER(student_id) LIKE LOWER($1)
      ORDER BY created_at DESC
    `, [`%${q}%`]);

    res.json({
      success: true,
      users: result.rows.map(u => ({
        id: u.id,
        email: u.email,
        name: `${u.first_name} ${u.last_name}`,
        firstName: u.first_name,
        lastName: u.last_name,
        role: u.role,
        studentId: u.student_id,
        phone: u.phone,
        personalEmail: u.personal_email,
        joinDate: formatDateTime(u.created_at),
        lastUpdated: formatDateTime(u.updated_at)
      }))
    });
  } catch (error) {
    console.error('Error searching users:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to search users'
    });
  }
});

router.patch('/:id/role', requireAdmin, readTargetId, async (req, res) => {
  const pool = getPool();
  try {
    const id = req.targetId;
    const targetRole = toRole(req.body?.role);
    if (!targetRole) {
      return res.status(400).json({ 
        success: false, 
        message: 'Invalid role. Must be one of: Student, Staff, Admin, Guest' 
      });
    }
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot change your own role.' });
    }

    const result = await pool.query(
      `UPDATE users 
       SET role = $1, updated_at = NOW() 
       WHERE id = $2 
       RETURNING id, role, first_name, last_name, email, updated_at`,
      [targetRole, id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    const user = result.rows[0];
    res.json({
      success: true,
      message: 'User role updated successfully',
      user: {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        email: user.email,
        role: user.role,
        updatedAt: user.updated_at
      }
    });
  } catch (error) {
    console.error('Error updating user role:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to update user role'
    });
  }
});

router.patch('/:id', requireAuth, async (req, res) => {
  const pool = getPool();
  try {
    const targetId = req.params.id === 'me' ? req.user.id : Number(req.params.id);
    if (!Number.isInteger(targetId) || targetId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid user ID.' });
    }
    if (targetId !== req.user.id && !req.user.isAdmin) {
      return res.status(403).json({ success: false, message: 'You can only edit your own profile.' });
    }

    const { firstName, lastName, phone, personalEmail, studentId } = req.body || {};
    if (studentId !== undefined && !req.user.isAdmin) {
      return res.status(403).json({ success: false, message: 'Only an administrator can change a student ID.' });
    }

    if (hasInvalidDetails(req.body)) {
      return res.status(400).json({ success: false, message: DETAILS_RULE });
    }
    if (firstName !== undefined && !firstName.trim()) {
      return res.status(400).json({ success: false, message: 'First name is required.' });
    }

    const updates = [];
    const values = [];
    let paramCount = 1;

    if (firstName !== undefined) {
      updates.push(`first_name = $${paramCount++}`);
      values.push(firstName);
    }
    if (lastName !== undefined) {
      updates.push(`last_name = $${paramCount++}`);
      values.push(lastName);
    }
    if (phone !== undefined) {
      updates.push(`phone = $${paramCount++}`);
      values.push(phone);
    }
    if (studentId !== undefined) {
      updates.push(`student_id = $${paramCount++}`);
      values.push(studentId);
    }
    if (personalEmail !== undefined) {
      updates.push(`personal_email = $${paramCount++}`);
      values.push(personalEmail);
    }
    if (updates.length === 0) {
      return res.status(400).json({ 
        success: false, 
        message: 'No fields to update' 
      });
    }

    updates.push(`updated_at = NOW()`);
    values.push(targetId);

    const query = `
      UPDATE users 
      SET ${updates.join(', ')}
      WHERE id = $${paramCount}
      RETURNING id, role, first_name, last_name, email, phone, personal_email, student_id, updated_at
    `;

    const result = await pool.query(query, values);

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    const user = result.rows[0];
    res.json({
      success: true,
      message: 'User updated successfully',
      user: {
        id: user.id,
        name: `${user.first_name} ${user.last_name}`,
        firstName: user.first_name,
        lastName: user.last_name,
        email: user.email,
        phone: user.phone,
        personalEmail: user.personal_email,
        studentId: user.student_id,
        role: user.role,
        updatedAt: user.updated_at
      }
    });
  } catch (error) {
    console.error('Error updating user:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to update user'
    });
  }
});

router.delete('/:id', requireAdmin, readTargetId, async (req, res) => {
  const pool = getPool();
  try {
    const id = req.targetId;
    if (id === req.user.id) {
      return res.status(400).json({ success: false, message: 'You cannot delete your own account here.' });
    }

    const result = await pool.query(
      'DELETE FROM users WHERE id = $1 RETURNING id, email',
      [id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ 
        success: false, 
        message: 'User not found' 
      });
    }

    res.json({
      success: true,
      message: 'User deleted successfully',
      user: result.rows[0]
    });
  } catch (error) {
    console.error('Error deleting user:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to delete user'
    });
  }
});

router.get("/me", requireAuth, async (req, res) => {
  try {
    const pool = getPool();
    const userId = req.user.id;

    const { rows } = await pool.query(
      `
      SELECT
        id,
        role,
        first_name,
        last_name,
        email,
        personal_email,
        student_id,
        phone,
        interests_text,
        created_at,
        updated_at
      FROM users
      WHERE id = $1
      `,
      [userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    return res.json(rows[0]);
  } catch (err) {
    console.error("Error in GET /api/users/me:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.put("/me/interests", requireAuth, async (req, res) => {
  try {
    const pool = getPool();
    const userId = req.user.id;

    let { interestsText } = req.body || {};
    if (typeof interestsText !== "string") {
      interestsText = "";
    }
    interestsText = interestsText.trim();

    const { rows } = await pool.query(
      `
      UPDATE users
      SET
        interests_text = $1,
        updated_at = NOW()
      WHERE id = $2
      RETURNING
        id,
        role,
        first_name,
        last_name,
        email,
        personal_email,
        student_id,
        phone,
        interests_text,
        created_at,
        updated_at
      `,
      [interestsText, userId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const updatedUser = rows[0];

    try {
      const { updateUserInterestsEmbedding } = require("../services/aiHub");
      if (updateUserInterestsEmbedding && interestsText) {
        updateUserInterestsEmbedding({
          userId,
          interestsText,
        }).catch((e) =>
          console.warn("Failed to send interests to AI hub:", e.message)
        );
      }
    } catch (e) {
      console.warn("AI hub not configured for interests embedding:", e.message);
    }

    return res.json(updatedUser);
  } catch (err) {
    console.error("Error in PUT /api/users/me/interests:", err);
    return res.status(500).json({ error: "Internal server error" });
  }
});

router.get('/attendance-logs', requireAuth, async (req, res) => {
  try {
    const { rows } = await getPool().query(
      `SELECT id, event_title AS "eventTitle", status, created_at AS "timestamp"
         FROM user_attendance_logs
        WHERE user_id = $1
        ORDER BY created_at DESC, id DESC
        LIMIT 25`,
      [req.user.id]
    );
    return res.json({ success: true, logs: rows });
  } catch (err) {
    console.error('[Users] Error fetching attendance logs:', err);
    return res.status(500).json({ message: 'Failed to fetch attendance logs.' });
  }
});

module.exports = router;
