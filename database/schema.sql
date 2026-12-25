-- ==============================================================================
-- MUSEngage (Murdoch University Student Portal) — Complete PostgreSQL Schema
-- Compatible with Supabase, Neon, AWS RDS, and Local PostgreSQL
-- ==============================================================================

-- 1. EXTENSIONS & ENUMS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'rec_action') THEN
    CREATE TYPE public.rec_action AS ENUM ('view', 'click', 'register', 'attend', 'dismiss', 'vote');
  END IF;
END $$;

-- 2. USERS & AUTHENTICATION
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  role TEXT NOT NULL DEFAULT 'Student',
  first_name TEXT,
  last_name TEXT,
  email TEXT NOT NULL UNIQUE,
  personal_email TEXT,
  student_id TEXT,
  phone TEXT,
  password_hash TEXT NOT NULL,
  interests_text TEXT NOT NULL DEFAULT '',
  interest_embedding JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);
CREATE INDEX IF NOT EXISTS idx_users_student_id ON users (student_id);
CREATE INDEX IF NOT EXISTS idx_users_role ON users (role);

-- 3. USER LOGIN HISTORY (AUDIT)
CREATE TABLE IF NOT EXISTS user_login_history (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  ip_address TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_login_history_user ON user_login_history (user_id, created_at DESC);

-- 4. GDPR / USER PRIVACY CONSENT
CREATE TABLE IF NOT EXISTS user_consent (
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
);

-- 5. CAMPUS NEWS & BULLETINS
CREATE TABLE IF NOT EXISTS campus_news (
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
);

-- 6. CAMPUS EVENTS
CREATE TABLE IF NOT EXISTS events (
  id SERIAL PRIMARY KEY,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  date DATE NOT NULL,
  venue TEXT NOT NULL,
  description TEXT NOT NULL,
  image_url TEXT,
  poster BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  event_embedding JSONB,
  event_embedding_updated_at TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_events_date ON events (date DESC);

-- 7. COMMUNITY DISCUSSIONS & POSTS
CREATE TABLE IF NOT EXISTS community_posts (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  category TEXT DEFAULT 'General',
  description TEXT NOT NULL,
  tags TEXT[],
  author_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  moderation_status TEXT NOT NULL DEFAULT 'publish',
  moderation_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  moderation_meta JSONB,
  image_url TEXT,
  upvotes INT NOT NULL DEFAULT 0,
  post_embedding JSONB,
  post_embedding_updated_at TIMESTAMP,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_status ON community_posts (moderation_status, created_at DESC);

-- 8. STUDENT COMPETITIONS
CREATE TABLE IF NOT EXISTS competition (
  id SERIAL PRIMARY KEY,
  hosts TEXT[],
  title TEXT NOT NULL,
  reward TEXT,
  venue TEXT,
  max_participants INTEGER,
  due DATE,
  description TEXT,
  banner_url TEXT,
  banner BYTEA,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS competition_registrations (
  id SERIAL PRIMARY KEY,
  competition_id INTEGER NOT NULL REFERENCES competition(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (competition_id, user_id)
);

-- 9. CAMPUS POLLS & VOTING (FOOLPROOF DE-DUPLICATION)
CREATE TABLE IF NOT EXISTS polls (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  poll_embedding JSONB,
  poll_embedding_updated_at TIMESTAMP
);

CREATE TABLE IF NOT EXISTS poll_options (
  id SERIAL PRIMARY KEY,
  poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS poll_votes (
  id SERIAL PRIMARY KEY,
  poll_id INTEGER NOT NULL REFERENCES polls(id) ON DELETE CASCADE,
  option_id INTEGER NOT NULL REFERENCES poll_options(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT poll_votes_unique_user_poll_idx UNIQUE (poll_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_poll_votes_poll_id ON poll_votes (poll_id);
CREATE INDEX IF NOT EXISTS idx_poll_votes_user_id ON poll_votes (user_id);

-- 10. AI RECOMMENDATIONS & INTERACTION TELEMETRY
CREATE TABLE IF NOT EXISTS rec_interactions (
  id BIGSERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  content_id INTEGER NOT NULL,
  content_type TEXT NOT NULL DEFAULT 'event',
  action public.rec_action NOT NULL,
  ts TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  meta JSONB
);

CREATE INDEX IF NOT EXISTS idx_rec_interactions_user ON rec_interactions (user_id, ts DESC);

CREATE TABLE IF NOT EXISTS rec_suggestion_cache (
  suggestion_id BIGSERIAL PRIMARY KEY,
  user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  headline JSONB NOT NULL DEFAULT '[]'::jsonb,
  posts JSONB NOT NULL DEFAULT '[]'::jsonb,
  polls JSONB NOT NULL DEFAULT '[]'::jsonb,
  competitions JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 11. GUILD MERCHANDISE CATALOG & ORDERS
CREATE TABLE IF NOT EXISTS merch_products (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  sku TEXT NOT NULL UNIQUE,
  description TEXT,
  category TEXT NOT NULL,
  price NUMERIC(10,2) NOT NULL CHECK (price >= 0),
  stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  image_url TEXT,
  sizes TEXT[] DEFAULT ARRAY['One Size'],
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_merch_category ON merch_products (category, is_active);
CREATE INDEX IF NOT EXISTS idx_merch_sku ON merch_products (sku);

CREATE TABLE IF NOT EXISTS merch_orders (
  id SERIAL PRIMARY KEY,
  purchaser_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  purchaser_name TEXT,
  purchaser_email TEXT,
  purchaser_phone TEXT,
  pickup_option TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  is_paid BOOLEAN NOT NULL DEFAULT FALSE,
  subtotal_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  tax_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  total_amount NUMERIC(10,2) NOT NULL DEFAULT 0,
  items JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 12. STUDENT FEEDBACK & CAMPUS REPORTS
CREATE TABLE IF NOT EXISTS feedback_submissions (
  id SERIAL PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  contact_email TEXT,
  category TEXT NOT NULL,
  message TEXT NOT NULL,
  facility_location TEXT,
  file_url TEXT,
  attachment_path TEXT,
  attachment_mime_type TEXT,
  attachment_size INTEGER,
  status TEXT NOT NULL DEFAULT 'pending',
  moderated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  moderated_at TIMESTAMPTZ,
  moderator_response TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_feedback_user_status ON feedback_submissions (user_id, status);

-- 13. STUDENT GAMIFICATION & REWARD POINTS
CREATE TABLE IF NOT EXISTS reward_points (
  id SERIAL PRIMARY KEY,
  user_id INTEGER UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  points INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 14. STUDENT SPOTLIGHT
CREATE TABLE IF NOT EXISTS student_spotlights (
  id SERIAL PRIMARY KEY,
  student_name TEXT NOT NULL,
  major TEXT,
  class_year TEXT,
  achievements TEXT,
  quote TEXT,
  image_url TEXT,
  featured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
