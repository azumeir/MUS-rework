const { getPool } = require('../db');
const { insertDemoContent } = require('../db/demoContent');
const merchandiseCatalog = require('../db/murdochMerchandiseCatalog.json');
const { seedDashboardData, seedMerchandiseData, seedTimetable, seedUsersData } = require('../db/seeds');

const SINGAPORE_OFFSET_MS = 8 * 60 * 60 * 1000;

const DEMO_EMAILS = ['admin@murdoch.edu.au', 'staff@murdoch.edu.au', 'student@murdoch.edu.au', 'guest@murdoch.edu.au'];

const CLEARED_TABLES = [
  'merch_order_items',
  'merch_orders',
  'reward_claims',
  'guild_offer_claims',
  'competition_registrations',
  'participation',
  'reward',
  'competition',
  'event_rsvps',
  'events',
  'campus_events',
  'poll_votes',
  'poll_options',
  'polls',
  'community_post_comments',
  'community_post_upvotes',
  'community_posts',
  'class_attendance_records',
  'unit_enrolments',
  'user_attendance_logs',
  'timetable_classes',
  'study_pod_reservations',
  'user_calendar_items',
  'calendar_items',
  'campus_news',
  'student_spotlights',
  'feedback_submissions',
  'rec_interactions',
  'rec_suggestion_cache',
  'reward_points',
  'user_login_history',
  'user_consent'
];

const KEPT_TABLES = ['audit_logs', 'sandbox_resets', 'users', 'merch_products'];

const isSandboxResetEnabled = () => process.env.ENABLE_SANDBOX_RESET === 'true';

const singaporeDay = () => new Date(Date.now() + SINGAPORE_OFFSET_MS).toISOString().slice(0, 10);

const runReset = async (day, { onlyIfDue }) => {
  const client = await getPool().connect();

  try {
    await client.query('BEGIN');
    await client.query("SELECT pg_advisory_xact_lock(HASHTEXT('sandbox_reset'))");

    if (onlyIfDue) {
      const { rows } = await client.query('SELECT 1 FROM sandbox_resets WHERE reset_day >= $1::DATE LIMIT 1', [day]);
      if (rows.length > 0) {
        await client.query('COMMIT');
        return null;
      }
    }

    for (const table of CLEARED_TABLES) {
      await client.query(`DELETE FROM ${table}`);
    }
    const deletedUsers = await client.query('DELETE FROM users WHERE email <> ALL($1::TEXT[])', [DEMO_EMAILS]);

    await client.query('DELETE FROM merch_products WHERE sku IS NULL OR sku <> ALL($1::TEXT[])', [
      merchandiseCatalog.map((product) => product.sku)
    ]);

    await seedMerchandiseData(client, { overwrite: true });
    await seedTimetable(client);
    await insertDemoContent(client);
    await seedUsersData(client, { overwrite: true });
    await seedDashboardData(client);

    await client.query(
      'INSERT INTO sandbox_resets (reset_day) VALUES ($1::DATE) ON CONFLICT (reset_day) DO UPDATE SET reset_at = NOW()',
      [day]
    );
    await client.query('COMMIT');

    console.log(`[SandboxReset] Demo data restored for ${day}. Accounts removed: ${deletedUsers.rowCount}.`);
    return { timestamp: new Date().toISOString(), deletedUserAccounts: deletedUsers.rowCount };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('[SandboxReset] Reset failed, nothing was changed:', error);
    throw error;
  } finally {
    client.release();
  }
};

const resetSandboxToBaseline = () => runReset(singaporeDay(), { onlyIfDue: false });

let checkedDay = null;
let pendingCheck = null;

const dailySandboxReset = async (_req, _res, next) => {
  const today = singaporeDay();
  if (!isSandboxResetEnabled() || checkedDay === today) return next();

  pendingCheck ??= runReset(today, { onlyIfDue: true })
    .then(() => {
      checkedDay = today;
    })
    .catch(() => {})
    .finally(() => {
      pendingCheck = null;
    });

  await pendingCheck;
  return next();
};

module.exports = {
  CLEARED_TABLES,
  KEPT_TABLES,
  dailySandboxReset,
  isSandboxResetEnabled,
  resetSandboxToBaseline
};
