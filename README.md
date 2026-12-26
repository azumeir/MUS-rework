# MUSEngage

MUSEngage is a student portal we built for a coursework project at Murdoch University. Students use it to see their timetable, check in to classes, RSVP to events, book study pods, post in the community, order merchandise and get Guild offer codes. Staff publish events and polls, hand over orders and answer feedback. Admins manage accounts and read the logs.

It is not an official university service. The shop takes no payments, and cafes on campus will not accept the offer codes.

Live site: https://mus-rework.vercel.app

## What it runs on

- `Frontend/` is a Next.js 16 app in TypeScript, styled with Tailwind.
- `Backend/` is an Express API that talks to PostgreSQL through `pg`. We host the database on Supabase.
- `AI_Service/` is a FastAPI app for checking posts and suggesting content. It is switched off for now because its model files are not in the repo. Without it, new posts are checked against a word list.
- `database/` has the schema, starter data and backup script.

## Running it locally

You need Node.js 20.9 or newer and a PostgreSQL database.

```bash
npm install
cp .env.example .env
```

Open `.env` and set `DATABASE_URL` and `JWT_SECRET`. If you have Docker, you can use the local database in this repo:

```bash
docker compose -f database/docker-compose.yml up -d postgres
```

Then use these values:

```
DATABASE_URL=postgresql://postgres:password123@localhost:5432/mus_auth
PGSSLMODE=disable
```

Create the tables, add the starter data and start both servers:

```bash
npm run db:migrate
npm run dev
```

The site opens at http://localhost:3001 and the API runs on port 3000. The sign-in page has buttons that sign you in as a demo student, staff member, admin or guest.

Creating an account and resetting a password both send a code by email, so those pages stay hidden until the `SMTP_` settings are filled in and `NEXT_PUBLIC_EMAIL_ENABLED` is `true`.

## Tests

```bash
npm test
npm run lint
npm run build
```

GitHub Actions runs the same three on every push to `main`.

## Deploying

The live frontend is on Vercel. Set `BACKEND_INTERNAL_URL` there to the address of the API, then redeploy, because the address is fixed when the site is built.

`render.yaml` sets up the API and the frontend on Render. It does not include the AI service.

## Screenshots

These use the demo accounts and starter data. Creating an account, signing in with a code and resetting a password only show when email is set up.

### Signing in and public pages

| Sign in | Create an account |
|---|---|
| ![Sign in page](docs/screenshots/sign-in.webp) | ![Create an account page](docs/screenshots/register.webp) |

| Sign in with a code | Reset your password |
|---|---|
| ![Sign in with a code page](docs/screenshots/otp.webp) | ![Reset your password page](docs/screenshots/forgot-password.webp) |

| Visitor home | Help |
|---|---|
| ![Visitor home page](docs/screenshots/guest.webp) | ![Help page](docs/screenshots/faq.webp) |

| Privacy and terms |
|---|
| ![Privacy and terms page](docs/screenshots/privacy.webp) |

### Student

Dashboard

![Dashboard page](docs/screenshots/dashboard.webp)

| Community | Timetable |
|---|---|
| ![Community page](docs/screenshots/community.webp) | ![Timetable page](docs/screenshots/timetable.webp) |

| Merchandise | Feedback |
|---|---|
| ![Merchandise page](docs/screenshots/merchandise.webp) | ![Feedback page](docs/screenshots/feedback.webp) |

| Campus pass | Guild offers |
|---|---|
| ![Campus pass page](docs/screenshots/campus-pass.webp) | ![Guild offers page](docs/screenshots/guild-offers.webp) |

### Staff

| Feedback and events | Stock and orders |
|---|---|
| ![Feedback and events page](docs/screenshots/staff.webp) | ![Stock and orders page](docs/screenshots/staff-stock.webp) |

| Codes and passes |
|---|
| ![Codes and passes page](docs/screenshots/staff-codes.webp) |

### Admin

| Overview | Accounts |
|---|---|
| ![Overview page](docs/screenshots/admin.webp) | ![Accounts page](docs/screenshots/admin-accounts.webp) |

| Moderation | Polls |
|---|---|
| ![Moderation page](docs/screenshots/admin-moderation.webp) | ![Polls page](docs/screenshots/admin-polls.webp) |

| Logs |
|---|
| ![Logs page](docs/screenshots/admin-logs.webp) |

## License

MIT, see [LICENSE.md](LICENSE.md).
