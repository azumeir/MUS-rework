const { getPool } = require('../db');

/**
 * Generates an 8-digit unique ID number starting with:
 * - 3 for Student
 * - 4 for Staff
 * - 5 for Admin
 * - 2 for Guest
 */
async function generateIdNumberForRole(role) {
  const norm = (role || '').trim().toLowerCase();
  let prefix = '3';
  if (norm.includes('guest') || norm.includes('visitor')) {
    prefix = '2';
  } else if (norm.includes('staff')) {
    prefix = '4';
  } else if (norm.includes('admin')) {
    prefix = '5';
  } else {
    prefix = '3';
  }

  const pool = getPool();
  const res = await pool.query(
    `SELECT MAX(CAST(student_id AS BIGINT)) AS max_id
     FROM users
     WHERE student_id ~ ('^' || $1 || '[0-9]{7}$')`,
    [prefix]
  );

  const baseMin = parseInt(prefix + '0000001', 10);
  const nextId = res.rows[0]?.max_id ? Number(res.rows[0].max_id) + 1 : baseMin;
  return String(nextId);
}

module.exports = {
  generateIdNumberForRole
};
