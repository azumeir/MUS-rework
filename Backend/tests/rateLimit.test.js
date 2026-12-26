const test = require('node:test');
const assert = require('node:assert/strict');
const { sendRequest, srcModule, startServer, stopServer } = require('./support/helpers');

test('sign-in limit counts wrong passwords, not people switching demo accounts', async (t) => {
  const { loginLimiter } = require(srcModule('middleware/rateLimit'));
  const server = await startServer((app) => {
    app.post('/login', loginLimiter, (req, res) => res.sendStatus(req.body.correct ? 200 : 401));
  });
  t.after(() => stopServer(server));
  const signIn = async (correct) => (await sendRequest(server, { method: 'POST', path: '/login', body: { correct } })).status;

  for (let i = 0; i < 25; i += 1) assert.equal(await signIn(true), 200);
  for (let i = 0; i < 10; i += 1) assert.equal(await signIn(false), 401);
  assert.equal(await signIn(false), 429);
});
