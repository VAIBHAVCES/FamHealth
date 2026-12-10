# Architecture

## Request flow

Browser (React) → `/api/*` route handlers → `src/server/services/*` → Postgres and object storage.
Every route goes through `route()` (JSON errors, cross-site origin check) and `requireCtx()`
(session cookie → user). Every service checks the user's role in the family that owns the
record (`requireRole` / `requireMember`). Roles: owner (manages people), member (adds and
edits records), viewer (read only).

## Data model

Fixed core tables (`src/server/db/schema.ts`):

| Table | Holds |
| --- | --- |
| `app_user`, `session` | Google accounts and hashed sessions |
| `family`, `membership`, `invite` | Who can see which family, with what role |
| `member` | People whose health is tracked (may have no login); `attrs` jsonb for settings |
| `event_type` | Registry of record kinds: JSON Schema for the data, UI hints, derived numbers |
| `event` | Anything on a date for a member; feature fields live in `data` jsonb |
| `observation` | Every number over time (`glucose` now; `creatinine`, `bp_systolic` later) |
| `document` | One original upload, content-addressed and immutable |
| `derivative` | Thumbnails, page images and AI copies (Phase 2); regenerable |
| `link` | Generic relation between any two records (`event --source_document--> document`) |
| `audit_log` | Who did what, when |

## Adding a feature without a migration

1. Add an entry to `src/server/db/event-types.seed.ts` (or a row in `event_type`): a key, a
   label, a JSON Schema for its fields, and UI hints. Example: `vaccination` with `vaccine`,
   `dose`, `nextDueOn`.
2. Deploy. The seed step upserts it. The backend validates new records against the schema,
   the form is rendered from the schema, and the record appears on the calendar.
3. If it has numbers worth charting, add an `observations` rule in `ui` (e.g.
   `{ code: "weight", valueField: "kg", defaultUnit: "kg" }`); values flow into `observation`.
4. A new relationship between records is a new `relation` name in `link`.

Rules: schemas only grow (new optional fields). A breaking change gets a new `version`; old
records keep their `schema_version`. Add an expression index only when a jsonb field becomes
slow to filter. Real core changes use `npm run db:generate`, which writes a SQL file to
`drizzle/` that runs automatically on deploy.

## Files

- Originals: `families/<familyId>/originals/<sha256>`. The browser hashes the file, gets a
  signed PUT URL, uploads directly, then `POST /api/documents/:id/complete` makes the backend
  re-read and re-hash the object. Mismatches are deleted and rejected.
- Same bytes uploaded twice are stored once (dedupe by hash within a family).
- A corrected scan is a new `document` row with `revision_of` set; the old one stays.
- Phase 2: derivatives (normalised copies for AI, page images) go under
  `families/<familyId>/derived/<sha256>/...` and every extracted field keeps a page number.
