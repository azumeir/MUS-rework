const adjustPoints = async (client, userId, delta) => {
  const { rows } = await client.query(
    `INSERT INTO reward_points (user_id, points, updated_at)
     VALUES ($1, GREATEST(0, $2::INT), NOW())
     ON CONFLICT (user_id)
     DO UPDATE SET points = GREATEST(0, reward_points.points + $2::INT), updated_at = NOW()
     RETURNING points`,
    [userId, delta]
  );
  return rows[0].points;
};

const recordActivity = (client, userId, title, status) =>
  client.query(
    'INSERT INTO user_attendance_logs (user_id, event_title, status) VALUES ($1, $2, $3)',
    [userId, title, status]
  );

const withTransaction = async (pool, run) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await run(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

class RequestError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const isInvalidValue = (error) => /^22/.test(error?.code || '');

const sendError = (res, error, fallbackMessage) => {
  if (error instanceof RequestError) {
    return res.status(error.status).json({ message: error.message });
  }
  if (isInvalidValue(error)) {
    return res.status(400).json({ message: 'One of the details is not valid. Check it and try again.' });
  }
  console.error(fallbackMessage, error);
  return res.status(500).json({ message: fallbackMessage });
};

module.exports = { adjustPoints, recordActivity, withTransaction, RequestError, isInvalidValue, sendError };
