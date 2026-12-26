const express = require('express');

const { getPool } = require('../db');
const { moderateText } = require('../middleware/moderation');
const { optionalAuth, requireAuth, requireStaff } = require('../utils/auth');
const { withTransaction, RequestError, sendError } = require('../services/activity');
const { POST_COLUMNS, POST_SOURCE } = require('../services/communityPostQuery');
const { embedContent } = require('../services/aiHub');
const { refreshAllUserCaches } = require('../services/cacheRefresher');

const router = express.Router();

const MODERATION_STATUSES = new Set(['publish', 'flagged', 'rejected']);
const MAX_TITLE_LENGTH = 160;
const MAX_BODY_LENGTH = 5000;

const parseId = (value) => {
  const id = Number(value);
  return Number.isInteger(id) && id > 0 ? id : null;
};

const readPostId = (req, res, next) => {
  req.postId = parseId(req.params.id);
  return req.postId ? next() : res.status(400).json({ message: 'Invalid post ID.' });
};

const normalizeTags = (rawTags) => {
  const list = Array.isArray(rawTags) ? rawTags : typeof rawTags === 'string' ? rawTags.split(',') : [];
  return list.map((tag) => (typeof tag === 'string' ? tag.trim() : '')).filter(Boolean).slice(0, 10);
};

const readImageUrl = (value) => {
  const url = typeof value === 'string' ? value.trim() : '';
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(url)) return url;
  throw new RequestError(400, 'The image must be an http(s) link or an uploaded picture.');
};

const indexPublishedPost = ({ id, title, category, description }) => {
  embedContent({ type: 'post', id, text: `${title} ${category || ''} ${description}` })
    .then(() => refreshAllUserCaches())
    .catch((err) => console.warn(`[Community] Recommendation index not updated for post ${id}:`, err.message));
};

router.get('/', optionalAuth, async (req, res) => {
  const { status, sort, category } = req.query;
  const viewerId = req.user?.id ?? null;
  const params = [viewerId];
  const conditions = [];

  if (req.user?.isStaff) {
    if (status) {
      params.push(status);
      conditions.push(`c.moderation_status = $${params.length}`);
    }
  } else {
    conditions.push(`(c.moderation_status = 'publish' OR (c.author_id = $1 AND c.moderation_status = 'flagged'))`);
  }
  if (category && category !== 'All') {
    params.push(category);
    conditions.push(`c.category = $${params.length}`);
  }

  try {
    const { rows } = await getPool().query(
      `SELECT ${POST_COLUMNS}
         FROM ${POST_SOURCE}
        ${conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : ''}
        ORDER BY ${sort === 'top' ? 'COALESCE(c.upvotes, 0) DESC, ' : ''}c.created_at DESC, c.id DESC
        LIMIT 100`,
      params
    );
    return res.json({ posts: rows });
  } catch (error) {
    return sendError(res, error, 'Unable to load posts.');
  }
});

router.post('/', requireAuth, async (req, res) => {
  const { title, description, category, tags, image_url: imageUrl } = req.body || {};
  const cleanTitle = typeof title === 'string' ? title.trim() : '';
  const cleanDescription = typeof description === 'string' ? description.trim() : '';
  const cleanCategory = typeof category === 'string' && category.trim() ? category.trim().slice(0, 60) : 'General';

  try {
    if (!cleanTitle || !cleanDescription) throw new RequestError(400, 'Title and description are required.');
    if (cleanTitle.length > MAX_TITLE_LENGTH || cleanDescription.length > MAX_BODY_LENGTH) {
      throw new RequestError(400, `Keep the title under ${MAX_TITLE_LENGTH} and the post under ${MAX_BODY_LENGTH} characters.`);
    }

    const image = readImageUrl(imageUrl);
    const cleanTags = normalizeTags(tags);
    const moderation = await moderateText(`${cleanTitle}\n${cleanDescription}\n${cleanTags.join(' ')}`, 'community_post');

    const inserted = await getPool().query(
      `INSERT INTO community_posts
         (title, category, description, tags, image_url, moderation_status, moderation_score, moderation_meta, author_id)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id`,
      [
        cleanTitle, cleanCategory, cleanDescription, cleanTags, image,
        moderation.status, moderation.score, moderation.meta, req.user.id
      ]
    );
    const { rows } = await getPool().query(`SELECT ${POST_COLUMNS} FROM ${POST_SOURCE} WHERE c.id = $2`, [
      req.user.id, inserted.rows[0].id
    ]);
    const post = rows[0];
    if (post.moderation_status === 'publish') indexPublishedPost(post);

    return res.status(201).json({
      message: post.moderation_status === 'publish' ? 'Post shared.' : 'Your post is being held for staff review.',
      post
    });
  } catch (error) {
    return sendError(res, error, 'Unable to share this post.');
  }
});

const setUpvote = (upvoted) => async (req, res) => {
  try {
    const upvotes = await withTransaction(getPool(), async (client) => {
      const post = await client.query(
        `SELECT COALESCE(upvotes, 0) AS upvotes FROM community_posts WHERE id = $1 AND moderation_status = 'publish' FOR UPDATE`,
        [req.postId]
      );
      if (post.rowCount === 0) throw new RequestError(404, 'Post not found.');

      const change = upvoted
        ? await client.query(
            'INSERT INTO community_post_upvotes (post_id, user_id) VALUES ($1, $2) ON CONFLICT (post_id, user_id) DO NOTHING',
            [req.postId, req.user.id]
          )
        : await client.query('DELETE FROM community_post_upvotes WHERE post_id = $1 AND user_id = $2', [
            req.postId, req.user.id
          ]);
      if (change.rowCount === 0) return post.rows[0].upvotes;

      const updated = await client.query(
        'UPDATE community_posts SET upvotes = GREATEST(0, COALESCE(upvotes, 0) + $2::INT) WHERE id = $1 RETURNING upvotes',
        [req.postId, upvoted ? 1 : -1]
      );
      return updated.rows[0].upvotes;
    });
    return res.json({ id: req.postId, upvotes, has_upvoted: upvoted });
  } catch (error) {
    return sendError(res, error, 'Unable to update your upvote.');
  }
};

router.post('/:id/upvote', requireAuth, readPostId, setUpvote(true));
router.delete('/:id/upvote', requireAuth, readPostId, setUpvote(false));

router.delete('/:id', requireAuth, readPostId, async (req, res) => {
  try {
    const { rows } = await getPool().query('SELECT id, author_id FROM community_posts WHERE id = $1', [req.postId]);
    if (rows.length === 0) throw new RequestError(404, 'Post not found.');
    if (rows[0].author_id !== req.user.id && !req.user.isAdmin) {
      throw new RequestError(403, 'You are not authorized to delete this post.');
    }

    await getPool().query('DELETE FROM community_posts WHERE id = $1', [req.postId]);
    return res.json({ message: 'Post deleted.', id: req.postId });
  } catch (error) {
    return sendError(res, error, 'Unable to delete this post.');
  }
});

router.patch('/:id/status', requireStaff, readPostId, async (req, res) => {
  const { status } = req.body || {};
  if (!MODERATION_STATUSES.has(status)) {
    return res.status(400).json({ message: 'Status must be publish, flagged or rejected.' });
  }

  try {
    const { rows } = await getPool().query(
      `UPDATE community_posts SET moderation_status = $1, updated_at = NOW()
        WHERE id = $2
        RETURNING id, title, description, category, moderation_status`,
      [status, req.postId]
    );
    if (rows.length === 0) throw new RequestError(404, 'Post not found.');
    if (status === 'publish') indexPublishedPost(rows[0]);
    return res.json({ message: `Post status is now ${status}.`, post: rows[0] });
  } catch (error) {
    return sendError(res, error, 'Unable to update the post status.');
  }
});

const requireVisiblePost = async (postId, user) => {
  const { rows } = await getPool().query('SELECT author_id, moderation_status FROM community_posts WHERE id = $1', [postId]);
  const post = rows[0];
  const isVisible = post && (post.moderation_status === 'publish' || user?.isStaff || (user && post.author_id === user.id));
  if (!isVisible) throw new RequestError(404, 'Post not found.');
};

router.get('/:id/comments', optionalAuth, readPostId, async (req, res) => {
  try {
    await requireVisiblePost(req.postId, req.user);
    const { rows } = await getPool().query(
      `SELECT c.id, c.post_id, c.parent_id, c.author_id, c.author_name, c.author_role, c.content, c.created_at,
              COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), c.author_name) AS resolved_name,
              COALESCE(u.role, c.author_role) AS resolved_role
         FROM community_post_comments c
         LEFT JOIN users u ON u.id = c.author_id
        WHERE c.post_id = $1
        ORDER BY c.created_at ASC, c.id ASC`,
      [req.postId]
    );
    return res.json({ comments: rows });
  } catch (error) {
    return sendError(res, error, 'Unable to load comments.');
  }
});

router.post('/:id/comments', requireAuth, readPostId, async (req, res) => {
  const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
  const parentId = req.body?.parent_id ? parseId(req.body.parent_id) : null;

  try {
    if (!content) throw new RequestError(400, 'Comment content cannot be empty.');
    if (content.length > MAX_BODY_LENGTH) throw new RequestError(400, 'This comment is too long.');
    await requireVisiblePost(req.postId, req.user);

    if (req.body?.parent_id) {
      const parent = await getPool().query('SELECT 1 FROM community_post_comments WHERE id = $1 AND post_id = $2', [
        parentId, req.postId
      ]);
      if (parent.rowCount === 0) throw new RequestError(400, 'The comment you are replying to no longer exists.');
    }

    const moderation = await moderateText(content, 'community_comment');
    if (moderation.status !== 'publish') {
      throw new RequestError(422, 'This comment looks abusive and was not posted. Please reword it.');
    }

    const { rows } = await getPool().query(
      `INSERT INTO community_post_comments (post_id, parent_id, author_id, author_name, author_role, content)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, post_id, parent_id, author_id, author_name, author_role, content, created_at`,
      [req.postId, parentId, req.user.id, req.user.name, req.user.role, content]
    );
    return res.status(201).json({
      message: 'Comment posted.',
      comment: { ...rows[0], resolved_name: req.user.name, resolved_role: req.user.role }
    });
  } catch (error) {
    return sendError(res, error, 'Unable to post this comment.');
  }
});

router.delete('/:id/comments/:commentId', requireAuth, readPostId, async (req, res) => {
  const commentId = parseId(req.params.commentId);
  try {
    if (!commentId) throw new RequestError(400, 'Invalid comment ID.');
    const { rows } = await getPool().query(
      'SELECT author_id FROM community_post_comments WHERE id = $1 AND post_id = $2',
      [commentId, req.postId]
    );
    if (rows.length === 0) throw new RequestError(404, 'Comment not found.');
    if (rows[0].author_id !== req.user.id && !req.user.isAdmin) {
      throw new RequestError(403, 'You are not authorized to delete this comment.');
    }

    await getPool().query('DELETE FROM community_post_comments WHERE id = $1', [commentId]);
    return res.json({ message: 'Comment deleted.', id: commentId });
  } catch (error) {
    return sendError(res, error, 'Unable to delete this comment.');
  }
});

module.exports = router;
