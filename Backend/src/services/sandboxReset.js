const { getPool } = require('../db');
const { seedMerchandiseData, seedUsersData } = require('../db/seeds');

const isSandboxResetEnabled = () => process.env.ENABLE_SANDBOX_RESET === 'true';

/**
 * Calculates milliseconds until the next 12:00 AM (00:00:00) in Singapore Time (SGT, UTC+8).
 */
function getMsUntilNextMidnightSGT() {
  const now = new Date();
  
  const sgtFormatter = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Singapore',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
    hour12: false
  });
  
  const parts = sgtFormatter.formatToParts(now);
  const partMap = {};
  parts.forEach(p => { partMap[p.type] = p.value; });

  const year = parseInt(partMap.year, 10);
  const month = parseInt(partMap.month, 10) - 1;
  const day = parseInt(partMap.day, 10);
  const hour = parseInt(partMap.hour, 10);
  const minute = parseInt(partMap.minute, 10);
  const second = parseInt(partMap.second, 10);

  const currentSgtMs = Date.UTC(year, month, day, hour, minute, second);
  const nextMidnightSgtMs = Date.UTC(year, month, day + 1, 0, 0, 0);

  const diffMs = nextMidnightSgtMs - currentSgtMs;
  return Math.max(diffMs, 1000);
}

/**
 * Resets the entire portal database back to its pristine original baseline state.
 * Purges all non-seed accounts, resets merchandise inventory, cleans up transient votes & orders,
 * and restores default demo credentials.
 */
async function resetSandboxToBaseline() {
  const pool = getPool();
  const client = await pool.connect();

  try {
    console.log('[SandboxReset] Resetting portal database to original baseline state...');
    await client.query('BEGIN');

    const PROTECTED_SEED_EMAILS = [
      'admin@murdoch.edu.au',
      'staff@murdoch.edu.au',
      'student@murdoch.edu.au',
      'guest@murdoch.edu.au'
    ];

    // 1. Delete all non-seed registered user accounts
    const deletedNonSeedUsers = await client.query(
      `DELETE FROM users
       WHERE LOWER(email) NOT IN ($1, $2, $3, $4)
       RETURNING id, email, role`,
      PROTECTED_SEED_EMAILS
    );

    // 2. Clear transient orders placed during demo sessions
    const deletedOrders = await client.query(`DELETE FROM merch_orders`);

    // 3. Clear feedback submissions
    const deletedFeedback = await client.query(`DELETE FROM feedback_submissions`);

    // 4. Clear transient user poll votes
    const deletedVotes = await client.query(`DELETE FROM poll_votes WHERE user_id IS NOT NULL`);

    // 5. Clear non-seed user calendar events and transient reminders
    await client.query(`DELETE FROM user_calendar_items WHERE source_type != 'orientation'`);

    // 6. Clear user login history & consent logs
    await client.query(`DELETE FROM user_login_history`);
    await client.query(`DELETE FROM user_consent`);

    // 6b. Clear transient competition registrations and reset reward points
    await client.query(`DELETE FROM competition_registrations`);
    await client.query(`DELETE FROM reward_claims`);
    await client.query(`DELETE FROM guild_offer_claims`);
    await client.query(`DELETE FROM event_rsvps`);
    await client.query(`DELETE FROM class_attendance_records`);
    await client.query(`DELETE FROM unit_enrolments`);
    await client.query(`DELETE FROM user_attendance_logs`);
    await client.query(`DELETE FROM study_pod_reservations`);
    await client.query(`UPDATE reward_points SET points = 0`);

    // 7. Clear transient community posts
    await client.query(`DELETE FROM community_posts WHERE author_id IS NOT NULL`);

    // 8. Restore pristine merchandise catalogue stock levels
    await seedMerchandiseData(client, { overwrite: true });

    // 9. Re-seed default users to ensure credentials, roles, and profiles are fully refreshed
    await seedUsersData(client, { overwrite: true });

    await client.query('COMMIT');

    const report = {
      success: true,
      timestamp: new Date().toISOString(),
      deletedUserAccounts: deletedNonSeedUsers.rowCount,
      deletedOrders: deletedOrders.rowCount,
      deletedFeedback: deletedFeedback.rowCount,
      deletedVotes: deletedVotes.rowCount,
      message: 'Portal database successfully restored to pristine baseline state.'
    };

    console.log('[SandboxReset] Baseline restoration complete:', report);
    return report;
  } catch (error) {
    await client.query('ROLLBACK');
    console.error('[SandboxReset] Failed to reset database to baseline:', error);
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Starts the self-healing scheduler targeting 12:00 AM Singapore Time (SGT).
 */
function startSandboxResetScheduler() {
  const scheduleNextRun = () => {
    const msUntilMidnight = getMsUntilNextMidnightSGT();
    const hours = (msUntilMidnight / (1000 * 60 * 60)).toFixed(2);
    console.log(`[SandboxReset] Next 12:00 AM SGT baseline reset scheduled in ${hours} hours (${msUntilMidnight} ms).`);

    setTimeout(async () => {
      try {
        console.log('[SandboxReset] 12:00 AM SGT reached. Initiating automatic nightly baseline reset...');
        await resetSandboxToBaseline();
      } catch (err) {
        console.error('[SandboxReset] Nightly reset encountered an error:', err.message);
      } finally {
        // Schedule next midnight
        scheduleNextRun();
      }
    }, msUntilMidnight);
  };

  scheduleNextRun();
}

module.exports = {
  isSandboxResetEnabled,
  resetSandboxToBaseline,
  startSandboxResetScheduler,
  getMsUntilNextMidnightSGT
};
