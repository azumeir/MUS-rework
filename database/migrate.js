/**
 * Database Migration & Seeding Runner
 * Executes schema.sql and optionally the starter content against DATABASE_URL (Supabase or Local)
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

const { applySchema } = require('../Backend/src/db/schema');
const { insertDemoContent } = require('../Backend/src/db/demoContent');
const { seedMerchandiseData, seedTimetable, seedUsersData } = require('../Backend/src/db/seeds');
const { createPoolConfig } = require('../Backend/src/config/pool');

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  console.error('[Migration] Error: DATABASE_URL is not defined in environment variables or Backend/.env');
  console.error('Please configure your Supabase connection string before running migrations.');
  process.exit(1);
}

const pool = new Pool(createPoolConfig());

async function run() {
  const client = await pool.connect();
  try {
    console.log('[Migration] Connecting to PostgreSQL database...');
    
    const schemaPath = path.join(__dirname, 'schema.sql');
    console.log(`[Migration] Executing schema definitions from: ${schemaPath}`);
    const schemaSql = fs.readFileSync(schemaPath, 'utf8');
    await client.query(schemaSql);
    await applySchema(client);
    console.log('[Migration] Schema migration completed successfully.');

    const shouldSeed = process.argv.includes('--seed');
    if (shouldSeed) {
      await seedMerchandiseData(client);
      await insertDemoContent(client);
      await seedUsersData(client);
      await seedTimetable(client);
      console.log('[Migration] Seed dataset applied successfully.');
    }

    console.log('[Migration] Database is fully set up and ready.');
  } catch (err) {
    console.error('[Migration] Migration failed:', err.message);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

run();
