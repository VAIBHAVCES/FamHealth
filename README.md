# FamHealth

A private website where one family keeps its health records in one place: each member's
calendar (sugar readings, doctor visits with the medicines prescribed, bills, notes), the
original scanned files, and a summary page. Works in any phone or desktop browser.

Phase 1 (this code): Google sign-in, family and invites, members, sugar logging with trend
chart, calendar month and day views, doctor visits with a medicines section, bills, file
upload and a searchable file library. AI reading of scanned prescriptions comes in Phase 2.

## How it is built

| Part | Choice |
| --- | --- |
| Website and backend | Next.js 16 (React, TypeScript). Pages in `src/app` and `src/components`; the backend API in `src/app/api`, with all logic in `src/server` |
| Database | Postgres (Supabase free plan) via Drizzle ORM |
| Files | Any S3-compatible store (Supabase Storage now, Cloudflare R2 later) |
| Sign-in | Google, handled by our own backend (`arctic`), sessions stored hashed in Postgres |
| Hosting | Vercel Hobby (free) |

The browser only talks to `/api/*`. Only the backend holds database, storage and Google keys.
See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for the data model and how new features are
added without database migrations.

## Run it on your computer

Needs Node.js 22 or newer. No Docker, Postgres or cloud accounts needed for local use.

```bash
npm install
cp .env.example .env.local      # then edit as below
```

Put this in `.env.local` for local use:

```
DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres
DB_POOL_MAX=1
STORAGE_DRIVER=local
DEV_LOGIN=1
APP_URL=http://localhost:3000
```

```bash
npm run dev:db                  # terminal 1: embedded Postgres on port 5433 (data in .local-db/)
DATABASE_URL=postgres://postgres@127.0.0.1:5433/postgres npm run db:migrate
npm run dev                     # terminal 2
```

Open http://localhost:3000/api/auth/dev?email=you@example.com to sign in without Google
(works only when `DEV_LOGIN=1` and not in production). Files are kept in `.local-storage/`.

Checks: `npm test` (backend tests on an in-memory Postgres), `npm run typecheck`, `npm run lint`.

## Put it online for free

All of these have free plans that are enough for one family.

### 1. Supabase (database and file storage)

1. Create a project at supabase.com. Pick region **Mumbai (ap-south-1)**. Save the database password.
2. **Connect** > copy the **Transaction pooler** URI (port 6543) as `DATABASE_URL`, and the
   **Session pooler** or direct URI (port 5432) as `DIRECT_DATABASE_URL`.
3. **Storage** > create a bucket `famhealth-originals`, **private** (public off).
4. **Storage** > **S3 Connection**: copy the endpoint into `S3_ENDPOINT`, the region into
   `S3_REGION`, and create an access key for `S3_ACCESS_KEY_ID` / `S3_SECRET_ACCESS_KEY`.

Free plan: 500 MB database, 1 GB files. The project pauses after a week without use; the
`Keep alive` GitHub workflow prevents that once `APP_URL` is set as a repository variable.

### 2. Google sign-in

1. In Google Cloud Console create a project, then **APIs & Services** > **OAuth consent screen**:
   External, app name FamHealth, add your family's emails as test users (or publish it).
2. **Credentials** > **Create credentials** > **OAuth client ID** > Web application.
   - Authorised JavaScript origin: `https://<your-app>.vercel.app`
   - Authorised redirect URI: `https://<your-app>.vercel.app/api/auth/google/callback`
3. Copy the client ID and secret into `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`.

### 3. Resend (emails for email/password accounts)

People can also sign up with an email and password. FamHealth emails them a confirmation link
(and password reset links) through Resend.

1. Create an account at resend.com. **API Keys** > create a key with **Sending access** and put it in
   `RESEND_API_KEY`.
2. **Domains** > add a domain you own and add the DNS records it shows. Then set
   `EMAIL_FROM` to something like `FamHealth <no-reply@your-domain.com>`.
   Without a verified domain, Resend only delivers to your own Resend account email
   (sender `onboarding@resend.dev`), which is enough for testing.

Free plan: 3,000 emails a month, 100 a day. Locally, leave `RESEND_API_KEY` unset and the
links are printed in the `npm run dev` terminal instead.

### 4. Vercel (hosting)

1. At vercel.com, **Add New** > **Project** > import this GitHub repository.
2. Add every variable from `.env.example` (not the local-only ones). Set `APP_URL` to the
   Vercel URL.
3. Deploy. The build runs `npm run db:migrate` first, which creates tables and the built-in
   record types.
4. Sign in with Google. Every signed-in user lands on a dashboard listing the families they
   belong to and can create their own. Add members, then invite your family's Google emails
   from **Settings**.

## Privacy and safety

- A family's records are visible only to people in that family. A signed-in person's own
  records are also visible (read only) to every other family they belong to.
- Email/password accounts must confirm their email before they can sign in or join a family
  they were invited to.
- Original files are stored once under their SHA-256 hash and never overwritten. The backend
  re-hashes each upload before accepting it. Downloads use links that expire in 5 minutes.
- Every create, change, view and download is written to an audit log.
- Sessions are random tokens in an HttpOnly cookie; only their hash is stored.
- Passwords are hashed with scrypt. Email links are single use, and only their hash is stored.
- Profile pictures are cropped to 256×256 in the browser and kept in the same private bucket
  under `avatars/<userId>/`. They are shown through 1-hour signed links, to signed-in users only.
