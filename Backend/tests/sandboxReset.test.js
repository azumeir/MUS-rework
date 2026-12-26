const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stubDatabase } = require('./support/helpers');

const loadReset = ({ alreadyReset = false, failOn = null } = {}) => {
  const statements = [];
  stubDatabase(async (sql) => {
    statements.push(sql);
    if (failOn?.test(sql)) throw new Error('database is down');
    if (/FROM sandbox_resets/.test(sql)) return { rowCount: 0, rows: alreadyReset ? [{}] : [] };
    if (/COUNT\(\*\)/.test(sql)) return { rowCount: 1, rows: [{ count: 1 }] };
    if (/RETURNING id/.test(sql)) return { rowCount: 1, rows: [{ id: 1 }] };
    return { rowCount: 0, rows: [] };
  });
  return { ...require('../src/services/sandboxReset'), statements };
};

const count = (statements, pattern) => statements.filter((sql) => pattern.test(sql)).length;

const visit = async (middleware) => {
  let served = false;
  await middleware({}, {}, () => {
    served = true;
  });
  assert.ok(served, 'the request should still be answered');
};

test('daily reset', async (t) => {
  t.beforeEach(() => {
    process.env.ENABLE_SANDBOX_RESET = 'true';
  });
  t.after(() => {
    delete process.env.ENABLE_SANDBOX_RESET;
  });

  await t.test('does nothing when it is turned off', async () => {
    process.env.ENABLE_SANDBOX_RESET = 'false';
    const { dailySandboxReset, statements } = loadReset();
    await visit(dailySandboxReset);
    assert.equal(statements.length, 0);
  });

  await t.test('runs once for the first visits of the day', async () => {
    const { dailySandboxReset, statements } = loadReset();
    await Promise.all([visit(dailySandboxReset), visit(dailySandboxReset), visit(dailySandboxReset)]);
    await visit(dailySandboxReset);
    assert.equal(count(statements, /DELETE FROM users/), 1);
    assert.equal(count(statements, /^COMMIT/), 1);
  });

  await t.test('runs again on the first visit after midnight in Singapore', async (sub) => {
    sub.mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-26T15:59:00Z') });
    const { dailySandboxReset, statements } = loadReset();
    await visit(dailySandboxReset);
    sub.mock.timers.setTime(new Date('2026-12-26T16:01:00Z').getTime());
    await visit(dailySandboxReset);
    assert.equal(count(statements, /DELETE FROM users/), 2);
  });

  await t.test('deletes nothing when the day was already done before a restart', async () => {
    const { dailySandboxReset, statements } = loadReset({ alreadyReset: true });
    await visit(dailySandboxReset);
    assert.equal(count(statements, /DELETE FROM/), 0);
  });

  await t.test('rolls back, answers the visitor and tries again when it fails', async (sub) => {
    sub.mock.method(console, 'error', () => {});
    const { dailySandboxReset, statements } = loadReset({ failOn: /INSERT INTO events/ });
    await visit(dailySandboxReset);
    await visit(dailySandboxReset);
    assert.equal(count(statements, /^ROLLBACK/), 2);
    assert.equal(count(statements, /^COMMIT/), 0);
  });

  await t.test('covers every table in the schema', () => {
    const { CLEARED_TABLES, KEPT_TABLES } = loadReset();
    const schema = fs.readFileSync(path.join(__dirname, '../src/db/schema.js'), 'utf8');
    const tables = [...schema.matchAll(/CREATE TABLE IF NOT EXISTS (\w+)/g)].map((match) => match[1]);
    const missing = tables.filter((table) => !CLEARED_TABLES.includes(table) && !KEPT_TABLES.includes(table));
    assert.deepEqual(missing, [], 'add new tables to CLEARED_TABLES or KEPT_TABLES in services/sandboxReset.js');
  });
});
