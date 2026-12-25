const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const http = require('node:http');

const { authHeader } = require('./support/helpers');

const sendRequest = async (server, { method = 'GET', path, headers = {}, body = null }) => {
  const url = new URL(path, `http://127.0.0.1:${server.address().port}`);
  const fetchOptions = { method, headers };
  if (body) {
    fetchOptions.body = typeof body === 'string' ? body : JSON.stringify(body);
    fetchOptions.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(url, fetchOptions);
  const text = await res.text();
  let parsedBody = null;
  try {
    parsedBody = text ? JSON.parse(text) : null;
  } catch {
    parsedBody = text;
  }
  return { status: res.status, body: parsedBody };
};

describe('calendar crud routes', () => {
  let server;
  let queryStub;
  let mockItems;

  beforeEach(async () => {
    mockItems = [
      { id: 101, user_id: 7, source_type: 'personal', source_id: 1, title: 'My Study Group', date: '2026-10-20', time: '14:00', category: 'study' },
      { id: 102, user_id: 99, source_type: 'personal', source_id: 1, title: 'Other Student Note', date: '2026-10-22', time: '10:00', category: 'personal' }
    ];

    queryStub = async (text, params = []) => {
      if (text.includes('COALESCE(MAX(source_id), 0) + 1')) {
        return { rows: [{ next_source_id: 2 }] };
      }
      if (text.includes('INSERT INTO user_calendar_items')) {
        const newItem = {
          id: 103,
          user_id: params[0],
          source_type: 'personal',
          source_id: params[1],
          title: params[2],
          date: params[3],
          time: params[4],
          category: params[5],
          created_at: new Date()
        };
        mockItems.push(newItem);
        return { rows: [newItem] };
      }
      if (text.includes('SELECT id, user_id FROM user_calendar_items WHERE id = $1')) {
        const found = mockItems.find(it => it.id === Number(params[0]));
        return { rowCount: found ? 1 : 0, rows: found ? [found] : [] };
      }
      if (text.includes('UPDATE user_calendar_items')) {
        const id = Number(params[5]);
        const item = mockItems.find(it => it.id === id);
        if (item) {
          if (params[0]) item.title = params[0];
          if (params[1]) item.date = params[1];
          if (params[2]) item.time = params[3];
          if (params[4]) item.category = params[4];
          return { rowCount: 1, rows: [item] };
        }
        return { rowCount: 0, rows: [] };
      }
      if (text.includes('DELETE FROM user_calendar_items WHERE id = $1')) {
        const idToDelete = Number(params[0]);
        mockItems = mockItems.filter(it => it.id !== idToDelete);
        return { rowCount: 1, rows: [] };
      }
      return { rowCount: 0, rows: [] };
    };

    const dbModuleId = require.resolve('../src/db');
    delete require.cache[dbModuleId];
    require.cache[dbModuleId] = {
      id: dbModuleId,
      filename: dbModuleId,
      loaded: true,
      exports: { getPool: () => ({ query: queryStub }) }
    };

    const calendarModuleId = require.resolve('../src/routes/calendar');
    delete require.cache[calendarModuleId];
    delete require.cache[require.resolve('../src/utils/auth')];
    delete require.cache[require.resolve('../src/config/env')];
    const calendarRouter = require('../src/routes/calendar');

    const app = express();
    app.use(express.json());
    app.use('/api/calendar', calendarRouter);

    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, resolve));
  });

  afterEach(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
  });

  it('rejects event creation when unauthenticated with 401', async () => {
    const res = await sendRequest(server, {
      method: 'POST',
      path: '/api/calendar',
      body: { title: 'Study Session', date: '2026-10-25' }
    });
    assert.equal(res.status, 401);
  });

  it('rejects event creation with missing title or date with 400', async () => {
    const resNoTitle = await sendRequest(server, {
      method: 'POST',
      path: '/api/calendar',
      headers: authHeader(7),
      body: { title: '', date: '2026-10-25' }
    });
    assert.equal(resNoTitle.status, 400);

    const resNoDate = await sendRequest(server, {
      method: 'POST',
      path: '/api/calendar',
      headers: authHeader(7),
      body: { title: 'Exam Prep', date: '' }
    });
    assert.equal(resNoDate.status, 400);
  });

  it('creates personal calendar event for authenticated user with 201', async () => {
    const res = await sendRequest(server, {
      method: 'POST',
      path: '/api/calendar',
      headers: authHeader(7),
      body: { title: 'Robotics Workshop', date: '2026-10-25', time: '15:30', category: 'workshop' }
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.title, 'Robotics Workshop');
    assert.equal(res.body.date, '2026-10-25');
    assert.equal(res.body.time, '15:30');
    assert.equal(res.body.is_personal, true);
  });

  it('updates an existing personal calendar event with 200', async () => {
    const res = await sendRequest(server, {
      method: 'PUT',
      path: '/api/calendar/101',
      headers: authHeader(7),
      body: { title: 'Updated Study Group', time: '16:00' }
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.title, 'Updated Study Group');
    assert.equal(res.body.time, '16:00');
  });

  it('rejects editing an event owned by another user with 403', async () => {
    const res = await sendRequest(server, {
      method: 'PUT',
      path: '/api/calendar/102',
      headers: authHeader(7),
      body: { title: 'Hijack Event' }
    });
    assert.equal(res.status, 403);
  });

  it('allows owner to delete their calendar event with 200', async () => {
    const res = await sendRequest(server, {
      method: 'DELETE',
      path: '/api/calendar/101',
      headers: authHeader(7)
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.id, 101);
  });

  it('rejects deletion of event owned by another user with 403', async () => {
    const res = await sendRequest(server, {
      method: 'DELETE',
      path: '/api/calendar/102',
      headers: authHeader(7)
    });
    assert.equal(res.status, 403);
  });

  it('returns 404 when deleting nonexistent event', async () => {
    const res = await sendRequest(server, {
      method: 'DELETE',
      path: '/api/calendar/999',
      headers: authHeader(7)
    });
    assert.equal(res.status, 404);
  });
});
