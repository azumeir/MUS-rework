const POST_COLUMNS = `
  c.id, c.title, c.category, c.description, c.image_url, c.tags, c.created_at, c.author_id,
  c.moderation_status, c.moderation_score,
  COALESCE(c.upvotes, 0) AS upvotes,
  COALESCE(c.upvotes, 0) AS likes_count,
  (SELECT COUNT(*)::INT FROM community_post_comments pc WHERE pc.post_id = c.id) AS comments_count,
  EXISTS (SELECT 1 FROM community_post_upvotes pu WHERE pu.post_id = c.id AND pu.user_id = $1) AS has_upvoted,
  COALESCE(NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), ''), c.moderation_meta->>'author_name', 'Former member') AS author_name,
  COALESCE(u.role, c.moderation_meta->>'author_role', 'Student') AS author_role`;

const POST_SOURCE = 'community_posts c LEFT JOIN users u ON u.id = c.author_id';

module.exports = { POST_COLUMNS, POST_SOURCE };
