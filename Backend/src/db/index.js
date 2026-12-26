/**
 * MUSEngage — Database Connection & Lifecycle Facade
 * Provides high-level getPool() and ensureDatabase() functions.
 */

const { Pool } = require('pg');
const { createPoolConfig } = require('../config/pool');
const { applySchema } = require('./schema');
const { insertDemoContent } = require('./demoContent');
const { seedMerchandiseData, seedTimetable, seedUsersData } = require('./seeds');

const poolConfig = createPoolConfig();

const createPool = () => {
  const newPool = new Pool(poolConfig);
  newPool.on('error', (error) => console.error('[Database] Idle connection lost:', error.message));
  return newPool;
};

let pool = createPool();

const quoteIdentifier = (value) => `"${String(value).replace(/"/g, '""')}"`;
const getPool = () => pool;

const createDatabaseIfMissing = async () => {
  if (process.env.DATABASE_URL) {
    throw new Error('Automatic database creation is not supported when using DATABASE_URL.');
  }

  const targetDb = poolConfig.database;
  if (!targetDb) throw new Error('PGDATABASE must be specified when DATABASE_URL is not set.');

  const adminDatabase = process.env.PGROOT_DB || 'postgres';
  const adminPool = new Pool({ ...poolConfig, database: adminDatabase });

  try {
    await adminPool.query(`CREATE DATABASE ${quoteIdentifier(targetDb)}`);
    console.info(`Created missing database "${targetDb}".`);
  } catch (error) {
    if (error.code === '42P04') {
      console.info(`Database "${targetDb}" already exists. Continuing.`);
      return;
    }
    throw error;
  } finally {
    await adminPool.end().catch(() => {});
  }
};

const ensureDatabase = async () => {
  try {
    const client = await pool.connect();
    try {
      await applySchema(client);
      await seedMerchandiseData(client);
      await insertDemoContent(client);
      await seedUsersData(client);
      await seedTimetable(client);
    } finally {
      client.release();
    }
  } catch (error) {
    if (error.code === '3D000' && !process.env.DATABASE_URL) {
      console.warn(`Database "${poolConfig.database}" was not found. Attempting to create it...`);
      await createDatabaseIfMissing();
      await pool.end().catch(() => {});
      pool = createPool();
      await ensureDatabase();
      return;
    }

    if (error.code === '28P01') {
      console.error('PostgreSQL rejected credentials. Check PGUSER/PGPASSWORD.');
    }

    throw error;
  }
};

module.exports = {
  getPool,
  ensureDatabase
};