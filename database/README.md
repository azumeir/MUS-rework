# MUSEngage Database Architecture & Operations Guide

This directory contains all database schemas, seed datasets, migration scripts, backup tools, and configuration guides for **MUSEngage**.

---

## 📁 Directory Layout

```
database/
├── schema.sql           # Complete, reproducible PostgreSQL DDL schema (Tables, constraints, indexes)
├── seed.sql             # Initial seed dataset (News, events, starter polls, merchandise, test accounts)
├── migrate.js           # Automated migration runner script (works with Supabase or Local)
├── backup.js            # Extraction utility (dumps all tables to JSON / SQL backup files)
├── docker-compose.yml   # Optional local PostgreSQL + pgAdmin container
└── README.md            # This operations guide
```

---

## 🚀 Setting Up with Supabase (Free & Permanent)

Unlike Render (which wipes free databases after 30 days), **Supabase** retains your data permanently.

### Step 1: Create a Supabase Project
1. Go to [https://supabase.com](https://supabase.com) and create a free project.
2. Select your region (e.g. `ap-southeast-1` or `ap-southeast-2` for Australia/Singapore).
3. Set a secure database password.

### Step 2: Configure Connection String
1. In Supabase Dashboard, go to **Project Settings** $\rightarrow$ **Database** $\rightarrow$ **Connection string** $\rightarrow$ **URI**.
2. Select the **Session / Transaction Pooler** (Port `6543`) or Direct (Port `5432`).
3. Copy the URI and set it in your root [`.env`](../.env):
   ```env
   DATABASE_URL=postgresql://postgres.[YOUR-PROJECT-REF]:[YOUR-PASSWORD]@aws-0-[REGION].pooler.supabase.com:6543/postgres?pgbouncer=true
   ```

### Step 3: Run the Schema & Seeds
Run the migration script from root:
```bash
npm run db:migrate
```
*(Or to include starter seed data: `node database/migrate.js --seed`)*

Alternatively, copy the raw SQL from [`database/schema.sql`](./schema.sql) directly into the **Supabase SQL Editor** and click **RUN**.

---

## 💾 How to Extract & Back Up Your Database

To address the concern of extracting your database locally at any time:

Run:
```bash
npm run db:backup
```
*(Or `node database/backup.js`)*

This creates a full JSON snapshot of all tables in `database/backups/backup_YYYY-MM-DD-HH-mm-ss.json`, allowing you to inspect, export, or restore your database offline.

---

## 🛡️ Egress & Performance Optimizations Included

1. **Zero Binary Bloat**: Images and files are referenced via lightweight URLs (`image_url TEXT`), completely avoiding `BYTEA` multi-megabyte transfers over the wire.
2. **De-Duplication Constraint**: Strict `UNIQUE (poll_id, user_id)` constraint on `poll_votes` blocks duplicate ballot voting at the database engine level.
3. **B-Tree Indexes**: Indexed foreign keys and search columns prevent slow sequential scans.
4. **Row-Level Concurrency Locks**: Inventory updates in merchandise use `SELECT ... FOR UPDATE` with atomic transactions, eliminating race-condition overselling.
