const { PORT } = require('./config/env');
const app = require('./app');
const { ensureDatabase } = require('./db');
const { isSandboxResetEnabled, startSandboxResetScheduler } = require('./services/sandboxReset');

ensureDatabase()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`Authentication server listening on http://localhost:${PORT}`);
      if (isSandboxResetEnabled()) {
        startSandboxResetScheduler();
      }
    });
  })
  .catch((error) => {
    console.error('Failed to initialize the database schema', error);
    process.exit(1);
  });