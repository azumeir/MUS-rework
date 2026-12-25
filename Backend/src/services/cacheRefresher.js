const { getPool } = require('../db');
const { refreshSuggestions } = require('./dashboardService');

/**
 * Background job to regenerate recommendations for all active users.
 * This ensures they see the newly created/deleted content immediately
 * if it matches their interests/history.
 */
async function refreshAllUserCaches() {
  const pool = getPool();
  console.log('[CacheRefresher] Starting global cache update...');

  try {
    const { rows } = await pool.query(
      `SELECT id, interests_text FROM users
        WHERE interests_text <> '' AND id IN (SELECT user_id FROM rec_suggestion_cache)`
    );

    if (rows.length === 0) {
      console.log('[CacheRefresher] No users to update.');
      return;
    }

    console.log(`[CacheRefresher] Updating recommendations for ${rows.length} users...`);

    const results = await Promise.allSettled(rows.map((user) => refreshSuggestions(user.id, user.interests_text)));

    const successCount = results.filter(r => r.status === 'fulfilled').length;
    console.log(`[CacheRefresher] Complete. Updated ${successCount}/${rows.length} users.`);

  } catch (err) {
    console.error('[CacheRefresher] Critical failure:', err);
  }
}

module.exports = { refreshAllUserCaches };