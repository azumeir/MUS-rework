const express = require('express');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');

process.env.JWT_SECRET = 'test-secret';
process.env.AUDIT_LOG_FILE = path.join(os.tmpdir(), 'mus-test-audit.log');

const srcModule = (name) => require.resolve(`../../src/${name}`);

const USERS = {
  5: { id: 5, role: 'Admin', first_name: 'Ada', last_name: 'Admin', email: 'admin@example.edu', student_id: null },
  6: { id: 6, role: 'Staff', first_name: 'Stan', last_name: 'Staff', email: 'staff@example.edu', student_id: null },
  7: { id: 7, role: 'Student', first_name: 'Sam', last_name: 'Student', email: 'sam@example.edu', student_id: '35000007' },
  99: { id: 99, role: 'Student', first_name: 'Olive', last_name: 'Other', email: 'olive@example.edu', student_id: '35000099' }
};

const isUserLookup = (text) => /FROM users WHERE id = \$1/.test(text);

const stubDatabase = (query) => {
  Object.keys(require.cache)
    .filter((id) => /[\\/]Backend[\\/]src[\\/]/.test(id))
    .forEach((id) => delete require.cache[id]);

  const run = async (text, params = []) => {
    const sql = typeof text === 'string' ? text : text.text;
    const values = typeof text === 'string' ? params : text.values;
    if (isUserLookup(sql)) {
      const user = USERS[Number(values[0])];
      return { rowCount: user ? 1 : 0, rows: user ? [user] : [] };
    }
    return (await query(sql, values)) || { rowCount: 0, rows: [] };
  };
  const pool = { query: run, connect: async () => ({ query: run, release: () => {} }) };
  const id = srcModule('db');
  require.cache[id] = { id, filename: id, loaded: true, exports: { getPool: () => pool, ensureDatabase: async () => {} } };
};

const authHeader = (userId) => ({
  Authorization: `Bearer ${jwt.sign({ sub: userId }, process.env.JWT_SECRET, { expiresIn: '5m' })}`
});

const startServer = async (mount) => {
  const app = express();
  app.use(express.json());
  mount(app);
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, resolve));
  return server;
};

const stopServer = (server) => new Promise((resolve) => server.close(resolve));

const sendRequest = async (server, { method = 'GET', path, headers = {}, body = null, as = null }) => {
  const res = await fetch(new URL(path, `http://127.0.0.1:${server.address().port}`), {
    method,
    headers: {
      ...(body && !Buffer.isBuffer(body) ? { 'Content-Type': 'application/json' } : {}),
      ...(as ? authHeader(as) : {}),
      ...headers
    },
    body: body && !Buffer.isBuffer(body) && typeof body !== 'string' ? JSON.stringify(body) : body
  });
  const text = await res.text();
  let parsed = text;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { status: res.status, body: parsed };
};

module.exports = { authHeader, sendRequest, srcModule, startServer, stopServer, stubDatabase };
