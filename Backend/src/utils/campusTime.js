const CAMPUS_TIME_ZONE = 'Asia/Singapore';
const CAMPUS_TODAY_SQL = `(NOW() AT TIME ZONE '${CAMPUS_TIME_ZONE}')::DATE`;

const campusFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: CAMPUS_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
});

const campusNow = (now = new Date()) => {
  const parts = Object.fromEntries(campusFormatter.formatToParts(now).map((p) => [p.type, p.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
};

const DAY_MS = 24 * 60 * 60 * 1000;
const campusDay = (daysAgo = 0) => campusNow(new Date(Date.now() - daysAgo * DAY_MS)).date;

const campusLogTime = (now = new Date()) => {
  const { second } = Object.fromEntries(campusFormatter.formatToParts(now).map((p) => [p.type, p.value]));
  const { date, time } = campusNow(now);
  return `${date}:${time}:${second}`;
};

const isCalendarDate = (value) => {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(value);
};

module.exports = { CAMPUS_TIME_ZONE, CAMPUS_TODAY_SQL, campusDay, campusLogTime, campusNow, isCalendarDate };
