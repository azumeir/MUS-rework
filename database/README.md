# Database

PostgreSQL. The live site uses Supabase, and any Postgres 14 or newer works locally.

| File | What it does |
| --- | --- |
| `schema.sql` | Tables, constraints and indexes |
| `migrate.js` | Creates or updates the tables. Add `--seed` for the starter content |
| `backup.js` | Saves every table to a JSON file in `database/backups` |
| `docker-compose.yml` | Local Postgres and pgAdmin |

The backend also creates missing tables and starter content when it starts, so running the migration by hand is optional. The starter content is in `Backend/src/db`.

## Set up

Put the connection string in `.env` in the repository root as `DATABASE_URL`, then run:

```bash
npm run db:migrate
```

## Back up

```bash
npm run db:backup
```
