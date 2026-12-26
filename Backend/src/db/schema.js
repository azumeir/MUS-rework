/**
 * MUSEngage — Database Schema DDL Runner
 * Creates tables, enums, constraints, and indexes.
 */

const applySchema = async (client) => {
  const checkEnum = await client.query("SELECT 1 FROM pg_type WHERE typname = 'rec_action'");
  if (checkEnum.rowCount === 0) {
    await client.query(`CREATE TYPE public.rec_action AS ENUM ('view', 'click', 'register', 'attend', 'dismiss', 'vote')`);
  } else {
    try {
      await client.query(`ALTER TYPE public.rec_action ADD VALUE IF NOT EXISTS 'vote'`);
    } catch (e) {
    }
  }

  await client.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      role TEXT NOT NULL,
      first_name TEXT,
      last_name TEXT,
      email TEXT NOT NULL UNIQUE,
      personal_email TEXT,
      student_id TEXT,
      phone TEXT,
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      interests_text TEXT DEFAULT '' NOT NULL,
      interest_embedding JSONB
    )
  `);
  
  await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS interests_text TEXT DEFAULT '' NOT NULL`);
  await client.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS interest_embedding JSONB`);

  await client.query(`CREATE TABLE IF NOT EXISTS user_login_history (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    ip_address TEXT,
    user_agent TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS user_consent (
    id SERIAL PRIMARY KEY,
    user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    session_token TEXT UNIQUE,
    essential BOOLEAN NOT NULL DEFAULT TRUE,
    analytics BOOLEAN NOT NULL DEFAULT FALSE,
    email BOOLEAN NOT NULL DEFAULT FALSE,
    payment BOOLEAN NOT NULL DEFAULT FALSE,
    ai BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT user_consent_identity CHECK (user_id IS NOT NULL OR session_token IS NOT NULL)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS campus_news (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    summary TEXT,
    body TEXT,
    link TEXT,
    image_url TEXT,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    news_embedding JSONB,
    news_embedding_updated_at TIMESTAMP
  )`);

  await client.query(`
    CREATE TABLE IF NOT EXISTS events (
      id SERIAL PRIMARY KEY,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      date DATE NOT NULL,
      venue TEXT NOT NULL,
      description TEXT NOT NULL,
      poster BYTEA,
      created_at TIMESTAMP DEFAULT NOW(),
      event_embedding JSONB,
      event_embedding_updated_at TIMESTAMP
    )
  `);

  await client.query(`CREATE TABLE IF NOT EXISTS campus_events (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    location TEXT,
    start_time TIMESTAMPTZ,
    end_time TIMESTAMPTZ,
    image_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    event_embedding JSONB,
    event_embedding_updated_at TIMESTAMP,
    is_cancelled BOOLEAN DEFAULT FALSE NOT NULL,
    max_participants INTEGER CHECK (max_participants > 0)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS community_posts (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    category TEXT,
    description TEXT NOT NULL,
    tags TEXT[],
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    moderation_status TEXT DEFAULT 'publish' NOT NULL,
    moderation_score DOUBLE PRECISION DEFAULT 0 NOT NULL,
    moderation_meta JSONB,
    image_url TEXT,
    post_embedding JSONB,
    post_embedding_updated_at TIMESTAMP
  )`);

  await client.query(`
    CREATE TABLE IF NOT EXISTS competition (
      id SERIAL PRIMARY KEY,
      hosts TEXT[],
      title TEXT NOT NULL,
      reward TEXT,
      venue TEXT,
      max_participants INTEGER,
      due DATE,
      description TEXT,
      banner BYTEA,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    )
  `);

  await client.query(`CREATE TABLE IF NOT EXISTS polls (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    expires_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    poll_embedding JSONB,
    poll_embedding_updated_at TIMESTAMP
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS poll_options (
    id SERIAL PRIMARY KEY,
    poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    label TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS poll_votes (
    id SERIAL PRIMARY KEY,
    poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
    option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  try {
    await client.query(`
      DO $$
      BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint WHERE conname = 'poll_votes_unique_user_poll_idx'
        ) THEN
          ALTER TABLE poll_votes ADD CONSTRAINT poll_votes_unique_user_poll_idx UNIQUE (poll_id, user_id);
        END IF;
      END $$;
    `);
  } catch (err) {
    console.warn('Notice: poll_votes unique constraint check:', err.message);
  }

  await client.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS image_url TEXT`);
  await client.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS start_time TEXT`);
  await client.query(`ALTER TABLE events ADD COLUMN IF NOT EXISTS capacity INTEGER CHECK (capacity > 0)`);
  await client.query(`CREATE TABLE IF NOT EXISTS event_rsvps (
    id SERIAL PRIMARY KEY,
    event_id INTEGER NOT NULL REFERENCES events(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (event_id, user_id)
  )`);
  await client.query(`ALTER TABLE competition ADD COLUMN IF NOT EXISTS banner_url TEXT`);

  await client.query(`CREATE TABLE IF NOT EXISTS rec_interactions (
    id BIGSERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content_id INTEGER NOT NULL,
    content_type TEXT NOT NULL DEFAULT 'event',
    action public.rec_action NOT NULL,
    ts TIMESTAMPTZ DEFAULT NOW() NOT NULL,
    meta JSONB
  )`);
  
  try {
    await client.query(`ALTER TABLE rec_interactions RENAME COLUMN event_id TO content_id`);
  } catch (e) {}
  
  await client.query(`ALTER TABLE rec_interactions ADD COLUMN IF NOT EXISTS content_type TEXT NOT NULL DEFAULT 'event'`);
  
  try {
    await client.query(`ALTER TABLE rec_interactions DROP CONSTRAINT IF EXISTS rec_interactions_event_id_fkey`);
  } catch (e) {}

  await client.query(`CREATE TABLE IF NOT EXISTS rec_suggestion_cache (
    suggestion_id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    headline JSONB DEFAULT '[]'::jsonb NOT NULL,
    posts JSONB DEFAULT '[]'::jsonb NOT NULL,
    polls JSONB DEFAULT '[]'::jsonb NOT NULL,
    competitions JSONB DEFAULT '[]'::jsonb NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS student_spotlights (
    id SERIAL PRIMARY KEY,
    student_name TEXT NOT NULL,
    major TEXT,
    class_year TEXT,
    achievements TEXT,
    quote TEXT,
    image_url TEXT,
    featured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`
    CREATE TABLE IF NOT EXISTS reward_points (
      id SERIAL PRIMARY KEY,
      user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      points INTEGER NOT NULL DEFAULT 0,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `);

  await client.query(`CREATE TABLE IF NOT EXISTS calendar_items (
    id SERIAL PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT,
    start_time TIMESTAMPTZ NOT NULL,
    end_time TIMESTAMPTZ,
    location TEXT,
    category TEXT,
    link TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS user_calendar_items (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    source_type TEXT NOT NULL,
    source_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    date DATE NOT NULL,
    time TEXT,
    category TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, source_type, source_id)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS feedback_submissions (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    contact_email TEXT,
    category TEXT NOT NULL,
    message TEXT NOT NULL,
    facility_location TEXT,
    attachment_path TEXT,
    attachment_data BYTEA,
    attachment_original_name TEXT,
    attachment_mime_type TEXT,
    attachment_size INTEGER,
    status TEXT NOT NULL DEFAULT 'pending',
    moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    moderated_at TIMESTAMPTZ,
    moderator_response TEXT,
    moderator_response_updated_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS file_url TEXT`);
  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS rating SMALLINT CHECK (rating BETWEEN 1 AND 5)`);
  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS is_anonymous BOOLEAN NOT NULL DEFAULT FALSE`);
  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS attachment_data BYTEA`);
  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS attachment_original_name TEXT`);
  await client.query(`ALTER TABLE feedback_submissions ADD COLUMN IF NOT EXISTS moderator_response_updated_at TIMESTAMPTZ`);

  await client.query(`CREATE TABLE IF NOT EXISTS participation (
    id SERIAL PRIMARY KEY,
    competition_id INT REFERENCES competition(id) ON DELETE CASCADE,
    Participants_token TEXT UNIQUE NOT NULL,
    participants INT DEFAULT 0,
    joined_at TIMESTAMP DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS reward (
    id SERIAL PRIMARY KEY,
    competition_id INT REFERENCES competition(id) ON DELETE CASCADE,
    rewardToken TEXT NOT NULL,
    points INT DEFAULT 0,
    UNIQUE (competition_id, rewardToken)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS competition_registrations (
    id SERIAL PRIMARY KEY,
    competition_id INT REFERENCES competition(id) ON DELETE CASCADE,
    user_id INT NOT NULL,
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS merch_products (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL,
    sku TEXT NOT NULL UNIQUE,
    description TEXT,
    category TEXT NOT NULL,
    price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
    stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
    image_url TEXT,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_featured BOOLEAN NOT NULL DEFAULT FALSE,
    created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`ALTER TABLE merch_products ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL`);
  await client.query(`ALTER TABLE merch_products ADD COLUMN IF NOT EXISTS updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL`);
  await client.query(`ALTER TABLE merch_products ADD COLUMN IF NOT EXISTS sizes TEXT[] DEFAULT ARRAY['One Size']`);
  await client.query(`ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS image_url TEXT`);
  await client.query(`ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS author_id INTEGER REFERENCES users(id) ON DELETE SET NULL`);
  await client.query(`ALTER TABLE community_posts ADD COLUMN IF NOT EXISTS upvotes INTEGER NOT NULL DEFAULT 0`);
  await client.query(`CREATE TABLE IF NOT EXISTS community_post_upvotes (
    post_id INTEGER NOT NULL REFERENCES community_posts(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (post_id, user_id)
  )`);
  
  await client.query(`CREATE TABLE IF NOT EXISTS merch_orders (
    id SERIAL PRIMARY KEY,
    purchaser_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    purchaser_name TEXT,
    purchaser_email TEXT,
    purchaser_phone TEXT,
    pickup_option TEXT,
    status TEXT NOT NULL DEFAULT 'pending',
    is_paid BOOLEAN NOT NULL DEFAULT FALSE,
    is_cancelled BOOLEAN NOT NULL DEFAULT FALSE,
    is_fulfilled BOOLEAN NOT NULL DEFAULT FALSE,
    pickup_ready_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '2 days',
    subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
    tax_total NUMERIC(12,2) NOT NULL DEFAULT 0,
    total NUMERIC(12,2) NOT NULL DEFAULT 0,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS is_cancelled BOOLEAN NOT NULL DEFAULT FALSE`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS is_fulfilled BOOLEAN NOT NULL DEFAULT FALSE`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS pickup_ready_at TIMESTAMPTZ NOT NULL DEFAULT NOW() + INTERVAL '2 days'`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS subtotal NUMERIC(12,2) NOT NULL DEFAULT 0`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS tax_total NUMERIC(12,2) NOT NULL DEFAULT 0`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS total NUMERIC(12,2) NOT NULL DEFAULT 0`);
  await client.query(`ALTER TABLE merch_orders ADD COLUMN IF NOT EXISTS notes TEXT`);

  await client.query(`CREATE TABLE IF NOT EXISTS merch_order_items (
    id SERIAL PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES merch_orders(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES merch_products(id) ON DELETE RESTRICT,
    quantity INTEGER NOT NULL CHECK (quantity > 0),
    unit_price NUMERIC(10,2) NOT NULL CHECK (unit_price >= 0),
    line_total NUMERIC(12,2) GENERATED ALWAYS AS (unit_price * quantity) STORED,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`ALTER TABLE merch_order_items ADD COLUMN IF NOT EXISTS selected_size TEXT`);

  await client.query(`CREATE TABLE IF NOT EXISTS reward_claims (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    reward_id INTEGER NOT NULL REFERENCES reward(id) ON DELETE CASCADE,
    points INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE (user_id, reward_id)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS guild_offer_claims (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    offer_id TEXT NOT NULL,
    code TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    used_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await client.query(`CREATE INDEX IF NOT EXISTS guild_offer_claims_user_idx ON guild_offer_claims (user_id, offer_id)`);

  await client.query(`CREATE TABLE IF NOT EXISTS user_attendance_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    event_title TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS timetable_classes (
    id SERIAL PRIMARY KEY,
    unit_code TEXT NOT NULL,
    title TEXT NOT NULL,
    type TEXT NOT NULL,
    day_of_week TEXT NOT NULL,
    start_time TEXT NOT NULL,
    end_time TEXT NOT NULL,
    time_display TEXT NOT NULL,
    room TEXT NOT NULL,
    building TEXT NOT NULL,
    instructor TEXT,
    check_in_code TEXT,
    session_date DATE,
    attendance_points INTEGER DEFAULT 20
  )`);
  await client.query(`ALTER TABLE timetable_classes ALTER COLUMN check_in_code DROP NOT NULL`);
  await client.query(`ALTER TABLE timetable_classes ALTER COLUMN session_date DROP NOT NULL`);
  await client.query(`ALTER TABLE timetable_classes ADD COLUMN IF NOT EXISTS check_in_expires_at TIMESTAMPTZ`);

  await client.query(`CREATE TABLE IF NOT EXISTS unit_enrolments (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    unit_code TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, unit_code)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS class_attendance_records (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
    class_id INTEGER REFERENCES timetable_classes(id) ON DELETE CASCADE,
    attended_date DATE NOT NULL DEFAULT CURRENT_DATE,
    points_awarded INTEGER NOT NULL DEFAULT 20,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    UNIQUE (user_id, class_id, attended_date)
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS audit_logs (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    action_type TEXT NOT NULL,
    resource_type TEXT NOT NULL,
    details JSONB,
    ip_address TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS community_post_comments (
    id SERIAL PRIMARY KEY,
    post_id INTEGER REFERENCES community_posts(id) ON DELETE CASCADE,
    parent_id INTEGER REFERENCES community_post_comments(id) ON DELETE CASCADE,
    author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    author_name TEXT NOT NULL,
    author_role TEXT DEFAULT 'Student',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS sandbox_resets (
    reset_day DATE PRIMARY KEY,
    reset_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);

  await client.query(`CREATE TABLE IF NOT EXISTS study_pod_reservations (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    user_name TEXT NOT NULL,
    user_email TEXT,
    building TEXT NOT NULL,
    pod_id TEXT NOT NULL,
    pod_name TEXT NOT NULL,
    level TEXT NOT NULL,
    reservation_date DATE NOT NULL,
    time_slot TEXT NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 4,
    booking_ref TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
  )`);
  await client.query(`ALTER TABLE study_pod_reservations ADD COLUMN IF NOT EXISTS booking_ref TEXT`);

  await client.query(`CREATE INDEX IF NOT EXISTS idx_user_attendance_logs_user ON user_attendance_logs (user_id, created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_competition_registrations_competition ON competition_registrations (competition_id, user_id)`);
  await client.query(`INSERT INTO participation (competition_id, participants_token)
    SELECT c.id, 'COMP-' || c.id || '-' || UPPER(SUBSTR(MD5(RANDOM()::TEXT || c.id), 1, 10))
      FROM competition c WHERE NOT EXISTS (SELECT 1 FROM participation p WHERE p.competition_id = c.id)`);
  await client.query(`INSERT INTO reward (competition_id, rewardToken, points)
    SELECT c.id, 'REWD-' || c.id || '-' || UPPER(SUBSTR(MD5(RANDOM()::TEXT || c.id), 1, 10)), 100
      FROM competition c WHERE NOT EXISTS (SELECT 1 FROM reward r WHERE r.competition_id = c.id)`);

  await client.query(`CREATE INDEX IF NOT EXISTS idx_post_comments_post_id ON community_post_comments (post_id, created_at ASC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_study_pod_res_date ON study_pod_reservations (reservation_date, time_slot)`);

  await client.query(`CREATE INDEX IF NOT EXISTS campus_events_start_time_idx ON campus_events (start_time)`);
  await client.query(`CREATE INDEX IF NOT EXISTS calendar_items_start_time_idx ON calendar_items (start_time)`);
  await client.query(`CREATE INDEX IF NOT EXISTS user_calendar_items_user_id_date_idx ON user_calendar_items (user_id, date, time)`);
  await client.query(`CREATE INDEX IF NOT EXISTS community_posts_created_at_idx ON community_posts (created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS community_posts_moderation_idx ON community_posts (moderation_status, created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS feedback_submissions_status_idx ON feedback_submissions (status, created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS merch_products_category_idx ON merch_products (category)`);
  await client.query(`CREATE INDEX IF NOT EXISTS merch_orders_status_idx ON merch_orders (status)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_poll_votes_poll_id ON poll_votes (poll_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_poll_votes_option_id ON poll_votes (option_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_poll_options_poll_id ON poll_options (poll_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_participation_competition_id ON participation (competition_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_merch_orders_purchaser ON merch_orders (purchaser_user_id, created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_merch_order_items_order_id ON merch_order_items (order_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_study_pod_res_user ON study_pod_reservations (user_id, reservation_date)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_poll_votes_user_id ON poll_votes (user_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_events_date ON events (date DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_merch_category ON merch_products (category, is_active)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_merch_sku ON merch_products (sku)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_users_email ON users (email)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_rec_interactions_user ON rec_interactions (user_id, ts DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_rec_interactions_content ON rec_interactions (content_type, content_id)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_rec_cache_user_created ON rec_suggestion_cache (user_id, created_at DESC)`);
  await client.query(`CREATE INDEX IF NOT EXISTS idx_feedback_user_status ON feedback_submissions (user_id, status)`);
};

module.exports = {
  applySchema
};
