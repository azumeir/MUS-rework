const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

const { sendRequest, startServer, stopServer, stubDatabase } = require('./support/helpers');

describe('community posts routes', () => {
  let server;
  let posts;
  let upvotes;
  let lastListQuery;

  beforeEach(async () => {
    process.env.AI_MOD_URL = 'http://127.0.0.1:9/moderate';
    posts = [
      { id: 10, title: 'Student Post', description: 'Hello', author_id: 7, moderation_status: 'publish', upvotes: 3 },
      { id: 11, title: 'Other Post', description: 'Hi', author_id: 99, moderation_status: 'publish', upvotes: 0 }
    ];
    upvotes = new Set();
    lastListQuery = '';

    stubDatabase(async (text, params) => {
      const found = posts.find((post) => post.id === Number(params[0]));
      if (text.includes('INSERT INTO community_post_upvotes')) {
        const key = params.join(':');
        const added = !upvotes.has(key);
        upvotes.add(key);
        return { rowCount: added ? 1 : 0, rows: [] };
      }
      if (text.includes('DELETE FROM community_post_upvotes')) {
        return { rowCount: upvotes.delete(params.join(':')) ? 1 : 0, rows: [] };
      }
      if (text.includes('UPDATE community_posts SET upvotes')) {
        found.upvotes += params[1];
        return { rowCount: 1, rows: [{ upvotes: found.upvotes }] };
      }
      if (text.includes('DELETE FROM community_posts')) {
        posts = posts.filter((post) => post !== found);
        return { rowCount: 1, rows: [] };
      }
      if (text.includes('INSERT INTO community_posts')) {
        posts.push({ id: 12, title: params[0], description: params[2], moderation_status: params[5], author_id: params[8], upvotes: 0 });
        return { rowCount: 1, rows: [{ id: 12 }] };
      }
      if (text.includes('WHERE c.id = $2')) return { rows: posts.filter((post) => post.id === params[1]) };
      if (text.includes('LIMIT 100')) {
        lastListQuery = text;
        return { rows: posts };
      }
      if (text.includes('FROM community_posts WHERE id = $1')) {
        return { rowCount: found ? 1 : 0, rows: found ? [found] : [] };
      }
      return null;
    });

    server = await startServer((app) => app.use('/api/community-posts', require('../src/routes/communityPosts')));
  });

  afterEach(() => stopServer(server));

  const send = (method, path, options) => sendRequest(server, { method, path: `/api/community-posts${path}`, ...options });

  it('returns 404 when deleting a post that does not exist', async () => {
    assert.equal((await send('DELETE', '/9999', { as: 7 })).status, 404);
  });

  it('refuses deletion by someone who is not the author', async () => {
    const res = await send('DELETE', '/10', { as: 99 });
    assert.equal(res.status, 403);
    assert.equal(res.body.message, 'You are not authorized to delete this post.');
  });

  it('ignores a spoofed x-user-id header', async () => {
    assert.equal((await send('DELETE', '/10', { headers: { 'x-user-id': '5' } })).status, 401);
    assert.equal(posts.length, 2);
  });

  it('lets the author and an admin delete a post', async () => {
    assert.equal((await send('DELETE', '/10', { as: 7 })).status, 200);
    assert.equal((await send('DELETE', '/11', { as: 5 })).status, 200);
    assert.equal(posts.length, 0);
  });

  it('counts one upvote per student however often they press it', async () => {
    assert.equal((await send('POST', '/10/upvote')).status, 401);
    const first = await send('POST', '/10/upvote', { as: 7 });
    const second = await send('POST', '/10/upvote', { as: 7 });
    assert.deepEqual(first.body, { id: 10, upvotes: 4, has_upvoted: true });
    assert.deepEqual(second.body, { id: 10, upvotes: 4, has_upvoted: true });
  });

  it('takes an upvote back once', async () => {
    await send('POST', '/10/upvote', { as: 7 });
    const first = await send('DELETE', '/10/upvote', { as: 7 });
    const second = await send('DELETE', '/10/upvote', { as: 7 });
    assert.deepEqual(first.body, { id: 10, upvotes: 3, has_upvoted: false });
    assert.deepEqual(second.body, { id: 10, upvotes: 3, has_upvoted: false });
  });

  it('only shows moderated posts to staff', async () => {
    await send('GET', '?status=rejected', { as: 7 });
    assert.match(lastListQuery, /moderation_status = 'publish'/);
    await send('GET', '?status=rejected', { as: 6 });
    assert.doesNotMatch(lastListQuery, /moderation_status = 'publish'/);
  });

  it('holds abusive posts, including abusive titles, when the AI service is down', async () => {
    const held = await send('POST', '', { as: 7, body: { title: 'go die', description: 'Friendly text' } });
    assert.equal(held.status, 201);
    assert.equal(held.body.post.moderation_status, 'flagged');
  });

  it('publishes ordinary posts when the AI service is down', async () => {
    const res = await send('POST', '', { as: 7, body: { title: 'Class in Scunthorpe', description: 'Assessment and shiitake lunch' } });
    assert.equal(res.body.post.moderation_status, 'publish');
  });
});
