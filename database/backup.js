/**
 * MUSEngage — Database Extraction & Backup Utility
 * Exports all database tables and rows to a local JSON / SQL snapshot.
 */

const fs = require('fs');
const path = require('path');

const resolveModule = (name) => {
  try {
    return require(name);
  } catch {
    return require(path.resolve(__dirname, `../Backend/node_modules/${name}`));
  }
};

const { Pool } = resolveModule('pg');
const dotenv = resolveModule('dotenv');

const rootEnv = path.resolve(__dirname, '../.env');
const localEnv = path.resolve(__dirname, '.env');

if (fs.existsSync(rootEnv)) {
  dotenv.config({ path: rootEnv });
} else if (fs.existsSync(localEnv)) {
  dotenv.config({ path: localEnv });
} else {
  dotenv.config();
}

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('[Backup] Error: DATABASE_URL is not set.');
  process.exit(1);
}

const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false }
});

const TABLES_TO_BACKUP = [
  'users',
  'user_login_history',
  'user_consent',
  'campus_news',
  'events',
  'community_posts',
  'competition',
  'competition_registrations',
  'polls',
  'poll_options',
  'poll_votes',
  'merch_products',
  'merch_orders',
  'feedback_submissions',
  'reward_points',
  'student_spotlights'
];

async function exportDatabase() {
  const client = await pool.connect();
  try {
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const backupDir = path.join(__dirname, 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }

    const backupFile = path.join(backupDir, `backup_${timestamp}.json`);
    console.log(`[Backup] Starting database backup to: ${backupFile}`);

    const backupData = {
      timestamp: new Date().toISOString(),
      tables: {}
    };

    for (const table of TABLES_TO_BACKUP) {
      try {
        const result = await client.query(`SELECT * FROM ${table}`);
        backupData.tables[table] = result.rows;
        console.log(`  - Exported ${result.rowCount} rows from "${table}"`);
      } catch (err) {
        console.warn(`  [Notice] Skipped table "${table}":`, err.message);
      }
    }

    fs.writeFileSync(backupFile, JSON.stringify(backupData, null, 2), 'utf8');
    console.log(`\n[Backup] Complete! Successfully saved to ${backupFile}`);
  } catch (err) {
    console.error('[Backup] Backup failed:', err.message);
  } finally {
    client.release();
    await pool.end();
  }
}

exportDatabase();
