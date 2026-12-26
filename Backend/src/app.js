const express = require('express');
const cors = require('cors');

const authRoutes = require('./routes/auth');
const consentRoutes = require('./routes/consent');
const dashboardRoutes = require('./routes/dashboard');
const communityPostsRoutes = require('./routes/communityPosts');
const pollsRoutes = require('./routes/polls');
const feedbackRoutes = require('./routes/feedback');
const recoRoutes = require('./routes/reco');
const merchRoutes = require('./routes/merchandise');
const { limiter, postLimiter } = require('./middleware/rateLimit');
const { checkInput } = require('./middleware/checkInput');
const auditRoutes = require('./routes/audit');
const { auditMiddleware } = require('./middleware/auditMiddleware');
const { dailySandboxReset } = require('./services/sandboxReset');
const competitionRoutes = require('./routes/competition');
const eventsRoute = require('./routes/events');
const usersRoutes = require('./routes/users');
const rewardRoute = require('./routes/rewardRoute');
const passRoutes = require('./routes/pass');
const offersRoutes = require('./routes/offers');
const analysisRoutes = require('./routes/analysis');
const calendarRoutes = require('./routes/calendar');
const studyPodsRoutes = require('./routes/studyPods');
const timetableRoutes = require('./routes/timetable');

const app = express();

app.set('trust proxy', 1);
app.use(
  cors({
    origin: true,
    credentials: true,
  })
);
app.use('/api/feedback', express.json({ limit: '15mb' }));
app.use(express.json({ limit: '1mb' }));
app.use(checkInput);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api', dailySandboxReset);
app.use(auditMiddleware);
app.use('/api/consent', consentRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/community-posts', postLimiter, communityPostsRoutes);
app.use('/api/polls', limiter, pollsRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/reco', recoRoutes);
app.use('/api/merch', merchRoutes);
app.use('/api/auth', limiter, authRoutes);
app.use('/logs', auditRoutes);
app.use('/api/competition', competitionRoutes);
app.use('/api/reward', rewardRoute);
app.use('/api/users', usersRoutes);
app.use('/api/events', eventsRoute);
app.use('/api/pass', passRoutes);
app.use('/api/offers', offersRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/calendar', calendarRoutes);
app.use('/api/study-pods', studyPodsRoutes);
app.use('/api/timetable', timetableRoutes);

app.use((error, _req, res, _next) => {
  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'That request is too large.' });
  }
  if (error.type === 'entity.parse.failed') {
    return res.status(400).json({ message: 'The request body is not valid JSON.' });
  }
  if (error.name === 'MulterError') {
    return res.status(400).json({ message: error.message });
  }
  console.error('[Server] Unhandled error:', error);
  return res.status(500).json({ message: 'Something went wrong. Please try again.' });
});

module.exports = app;
