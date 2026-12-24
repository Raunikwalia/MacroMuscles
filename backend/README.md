# MacroMuscles Backend

Express + MySQL API for the MacroMuscles app.

## Setup

```bash
cp .env.example .env   # fill in values
npm install
npm run dev            # or: npm start
```

Requires Node 20+ and MySQL 8 (or a MySQL-compatible host such as TiDB Cloud). The database and all tables are created automatically on first start (`lib/db.js`).

## Environment variables

| Variable | Required | Purpose |
|---|---|---|
| `DATABASE_URL` | yes | `mysql://user:password@host:port/macromuscles`. TLS is used for any host except localhost. |
| `DB_SSL`, `DB_SSL_CA` | no | `DB_SSL=false` disables TLS, `true` forces it. `DB_SSL_CA` is a PEM CA certificate for hosts with a private CA (e.g. Aiven). |
| `JWT_SECRET` | yes | Long random string used to sign login tokens (`openssl rand -hex 32`). The server refuses to start without it. |
| `PORT` | no | Defaults to 3000 |
| `NODE_ENV` | no | Set to `production` in production |
| `SUPPORT_EMAIL` | recommended | Contact address shown on `/privacy` and `/terms` |
| `ADMIN_KEY` | recommended | Password for the `/admin` moderation page. Without it, admin routes are disabled. |
| `ADMIN_EMAIL` | recommended | Gets an email for every new report |
| `BREVO_API_KEY`, `EMAIL_FROM` | recommended | Sends password reset codes and report emails via [Brevo](https://brevo.com). `SMTP_USER`/`SMTP_PASS` (Gmail App Password) or `RESEND_API_KEY` also work. Without any of these, reset codes are only printed to the server log in development. |

Never commit `.env`. It is in `.gitignore`.

## Public pages

- `GET /privacy`: Privacy Policy (link this in App Store Connect)
- `GET /terms`: Terms of Use
- `GET /admin`: moderation queue (enter `ADMIN_KEY`)
- `GET /api/health`: health check

## Moderation

Users can report posts, comments and users, and block other users. A post or comment with 3 open reports is hidden automatically until reviewed. Open `/admin` on your server, enter your `ADMIN_KEY`, and for each report choose:

- **Dismiss**: keep the content (un-hides it if it was auto-hidden)
- **Remove content**: hide the post or comment
- **Remove + ban user**: hide it, suspend the account and hide all their content

Apple expects reports to be acted on within 24 hours, so check it daily (or set `ADMIN_EMAIL`).

## Security model

- Every route except register, login, forgot/reset password and health requires `Authorization: Bearer <token>`.
- The user is always taken from the token. Routes with a `:userId` for private data (history, nutrition, goals, measurements, stats, feed) return 403 for anyone else's ID.
- Auth endpoints are rate-limited per IP. Write endpoints are rate-limited per account (30/min), so users sharing a carrier or gym IP don't throttle each other.
- `DELETE /api/account` permanently removes the user and all their data.

## Muscle recovery map

- Every workout (`POST /api/workout-history`) and challenge (`POST /api/challenge-progress`) is stored with `muscle_groups`. The app sends the muscles from the exercises completed; if it doesn't, the server infers them from the workout/challenge name (`lib/muscles.js`). Records saved before this feature are inferred when read.
- `GET /api/muscle-recovery`: your sessions from the last 9 days with their muscle groups. The app turns these into "days since trained" using the phone's local date.
- `recovery_days` (2, 3 or 4) on the profile sets how long muscles stay coloured.
- `DELETE /api/workout-history/:id`: deletes one of your workouts, rolls back the totals it added and removes any feed post made from it.
- `GET /api/challenge-progress/:userId`: all your challenge sessions.

**Streaks:** a day counts if you finish a workout or a stand-alone cardio challenge (swim, sprint, cycle). Cardio keeps the streak alive, e.g. on a rest day, but doesn't add to the workout totals. The plank is part of an abs day, so on its own it doesn't count. The app sends its local date (`local_date`) so the right day is credited.

## Deployment

**Render:** `render.yaml` is included. Use a paid plan, because free instances sleep and App Review may hit a slow cold start. Set the environment variables in the dashboard.

**Fly.io:** `flyctl launch`, then `flyctl secrets set JWT_SECRET=... DATABASE_URL=...`, then `flyctl deploy`.
