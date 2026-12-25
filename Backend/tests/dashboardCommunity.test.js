const { describe, it, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert/strict');

describe('dashboard community posts integration', () => {
  let dashboardService;
  let queryStub;

  const mockCommunityPosts = [
    {
      id: 1,
      title: 'Looking for teammates for the upcoming CTF Hackathon!',
      description: 'Hi all! I am a 2nd year Murdoch CS student looking for 2 teammates with React / Python experience for the Cyber Hackathon.',
      category: 'Academic',
      tags: ['Hackathon', 'Coding'],
      author_id: 10,
      image_url: 'https://images.unsplash.com/photo-ctf.jpg',
      upvotes: 38,
      likes_count: 38,
      author_name: 'Alex Chen',
      author_role: 'Student',
      created_at: new Date('2026-10-12T10:00:00Z')
    },
    {
      id: 2,
      title: 'Campus Photography Club Meetup this Friday 4PM',
      description: 'Bring your cameras or phones! We will be walking around the native bushland tracks to capture golden hour light.',
      category: 'General',
      tags: ['Photography', 'Clubs'],
      author_id: 11,
      upvotes: 28,
      likes_count: 28,
      author_name: 'Sarah Jenkins',
      author_role: 'Student',
      created_at: new Date('2026-10-12T09:00:00Z')
    }
  ];

  beforeEach(() => {
    const dbModuleId = require.resolve('../src/db');
    delete require.cache[dbModuleId];
    delete require.cache[require.resolve('../src/services/dashboardService')];

    queryStub = async (text, params = []) => {
      if (text.includes('FROM community_posts')) {
        assert.ok(text.includes('ORDER BY COALESCE(c.upvotes, 0) DESC'), 'Community posts query should sort by upvotes DESC');
        return { rows: mockCommunityPosts };
      }
      return { rows: [] };
    };

    require.cache[dbModuleId] = {
      id: dbModuleId,
      filename: dbModuleId,
      loaded: true,
      exports: { getPool: () => ({ query: queryStub }), getDbPool: () => ({ query: queryStub }) }
    };

    dashboardService = require('../src/services/dashboardService');
  });

  afterEach(() => {
    delete require.cache[require.resolve('../src/services/dashboardService')];
  });

  it('includes upvotes and likes_count in dashboard posts response matching database counts', async () => {
    const result = await dashboardService.getDashboardData();

    assert.ok(Array.isArray(result.posts), 'result.posts should be an array');
    assert.equal(result.posts.length, 2);

    const post1 = result.posts.find((p) => p.id === 1);
    assert.ok(post1, 'Post 1 should be present');
    assert.equal(post1.upvotes, 38, 'Post 1 upvotes should be 38, not 0 or undefined');
    assert.equal(post1.likes_count, 38, 'Post 1 likes_count should be 38');
    assert.equal(post1.image_url, 'https://images.unsplash.com/photo-ctf.jpg', 'Post 1 image_url should be mapped');
    assert.equal(post1.author_name, 'Alex Chen');
    assert.equal(post1.author_id, 10);

    const post2 = result.posts.find((p) => p.id === 2);
    assert.ok(post2, 'Post 2 should be present');
    assert.equal(post2.image_url, null, 'Post 2 image_url should be null when not present');
    assert.equal(post2.upvotes, 28, 'Post 2 upvotes should be 28, not 0 or undefined');
    assert.equal(post2.likes_count, 28, 'Post 2 likes_count should be 28');
    assert.equal(post2.author_name, 'Sarah Jenkins');
    assert.equal(post2.author_id, 11);
  });
});
