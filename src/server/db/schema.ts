/**
 * FamHealth database schema.
 *
 * Only this small core is fixed. Feature-specific fields live in `event.data` (jsonb),
 * shaped by JSON Schemas stored in the `event_type` registry. New features are added
 * as registry rows, not migrations. See docs/ARCHITECTURE.md.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () => timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();
const deletedAt = () => timestamp("deleted_at", { withTimezone: true });

export const roleEnum = pgEnum("family_role", ["owner", "member", "viewer"]);
export const eventStatusEnum = pgEnum("event_status", ["draft", "confirmed"]);
export const eventSourceEnum = pgEnum("event_source", ["manual", "ai"]);
export const documentStatusEnum = pgEnum("document_status", ["pending", "stored"]);

// ---------- people and access ----------

export const appUser = pgTable("app_user", {
  id: uuid("id").primaryKey().defaultRandom(),
  googleSub: text("google_sub").unique(),
  email: text("email").notNull().unique(),
  name: text("name"),
  /** Google profile photo URL, refreshed on each Google sign-in. */
  avatarUrl: text("avatar_url"),
  /** Storage key of a photo the user uploaded; shown in preference to avatarUrl. */
  avatarKey: text("avatar_key"),
  /** scrypt hash for email/password sign-in; null for Google-only accounts. */
  passwordHash: text("password_hash"),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  createdAt: createdAt(),
});

export const authTokenKindEnum = pgEnum("auth_token_kind", ["verify_email", "reset_password"]);

/** Single-use email links (verification and password reset). Only a SHA-256 of the token is stored. */
export const authToken = pgTable(
  "auth_token",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    kind: authTokenKindEnum("kind").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("auth_token_user_idx").on(t.userId, t.kind)],
);

export const session = pgTable(
  "session",
  {
    // SHA-256 of the cookie token; the raw token is never stored.
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("session_user_idx").on(t.userId)],
);

export const family = pgTable("family", {
  id: uuid("id").primaryKey().defaultRandom(),
  name: text("name").notNull(),
  createdBy: uuid("created_by").references(() => appUser.id),
  createdAt: createdAt(),
});

export const membership = pgTable(
  "membership",
  {
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    role: roleEnum("role").notNull().default("member"),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.familyId, t.userId] })],
);

export const invite = pgTable(
  "invite",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    email: text("email").notNull(),
    role: roleEnum("role").notNull().default("member"),
    invitedBy: uuid("invited_by").references(() => appUser.id),
    createdAt: createdAt(),
    acceptedAt: timestamp("accepted_at", { withTimezone: true }),
  },
  (t) => [uniqueIndex("invite_family_email_idx").on(t.familyId, t.email)],
);

/** A person whose health is tracked. May have no login (e.g. a parent managed by others). */
export const member = pgTable(
  "member",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => appUser.id),
    name: text("name").notNull(),
    dob: date("dob"),
    sex: text("sex"),
    attrs: jsonb("attrs").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [index("member_family_idx").on(t.familyId)],
);

// ---------- extensible records ----------

/**
 * Registry of event kinds. `familyId` null = built-in type available to every family.
 * `schema` is a JSON Schema for `event.data`; `ui` holds display and derivation settings.
 */
export const eventType = pgTable(
  "event_type",
  {
    key: text("key").notNull(),
    version: integer("version").notNull().default(1),
    familyId: uuid("family_id").references(() => family.id, { onDelete: "cascade" }),
    label: text("label").notNull(),
    schema: jsonb("schema").$type<Record<string, unknown>>().notNull(),
    ui: jsonb("ui").$type<EventTypeUi>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.key, t.version] })],
);

export type ObservationRule = {
  /** Canonical metric code, e.g. "glucose". */
  code: string;
  /** Field in event.data holding the numeric value. */
  valueField: string;
  unitField?: string;
  defaultUnit?: string;
  contextField?: string;
};

export type EventTypeUi = {
  color?: string;
  icon?: string;
  /** Field in event.data used as the one-line title on calendars. */
  titleTemplate?: string;
  /** Numbers in event.data that are copied to `observation` for charts. */
  observations?: ObservationRule[];
  /** Ordered fields for the generic form renderer. */
  fields?: string[];
};

/** Anything that happens to a member on a date. The spine of the app. */
export const event = pgTable(
  "event",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    typeKey: text("type_key").notNull(),
    schemaVersion: integer("schema_version").notNull().default(1),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull(),
    title: text("title"),
    notes: text("notes"),
    data: jsonb("data").$type<Record<string, unknown>>().notNull().default({}),
    source: eventSourceEnum("source").notNull().default("manual"),
    status: eventStatusEnum("status").notNull().default("confirmed"),
    createdBy: uuid("created_by").references(() => appUser.id),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("event_member_time_idx").on(t.memberId, t.occurredAt),
    index("event_family_time_idx").on(t.familyId, t.occurredAt),
    index("event_data_gin").using("gin", t.data),
  ],
);

/** Every number over time (glucose now; creatinine, BP, weight later). */
export const observation = pgTable(
  "observation",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    eventId: uuid("event_id").references(() => event.id, { onDelete: "cascade" }),
    code: text("code").notNull(),
    value: doublePrecision("value").notNull(),
    unit: text("unit"),
    context: text("context"),
    observedAt: timestamp("observed_at", { withTimezone: true }).notNull(),
    attrs: jsonb("attrs").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [index("observation_member_code_time_idx").on(t.memberId, t.code, t.observedAt)],
);

/**
 * One uploaded original. The bytes at `storageKey` are immutable for the life of this
 * revision: content-addressed by SHA-256 and never overwritten. A corrected scan is a new
 * row with `revisionOf` pointing at the previous one.
 */
export const document = pgTable(
  "document",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    memberId: uuid("member_id")
      .notNull()
      .references(() => member.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().default("other"),
    title: text("title"),
    sha256: text("sha256").notNull(),
    sizeBytes: bigint("size_bytes", { mode: "number" }).notNull(),
    mime: text("mime").notNull(),
    originalFilename: text("original_filename").notNull(),
    storageKey: text("storage_key").notNull(),
    status: documentStatusEnum("status").notNull().default("pending"),
    documentDate: date("document_date").notNull(),
    revisionOf: uuid("revision_of"),
    uploadedBy: uuid("uploaded_by").references(() => appUser.id),
    createdAt: createdAt(),
    deletedAt: deletedAt(),
  },
  (t) => [
    index("document_member_date_idx").on(t.memberId, t.documentDate),
    index("document_family_date_idx").on(t.familyId, t.documentDate),
    index("document_family_sha_idx").on(t.familyId, t.sha256),
  ],
);

/** Thumbnails, page images and normalised copies for AI. Regenerable; originals never change. */
export const derivative = pgTable("derivative", {
  id: uuid("id").primaryKey().defaultRandom(),
  documentId: uuid("document_id")
    .notNull()
    .references(() => document.id, { onDelete: "cascade" }),
  kind: text("kind").notNull(),
  page: integer("page"),
  storageKey: text("storage_key").notNull(),
  mime: text("mime").notNull(),
  createdAt: createdAt(),
});

/** Generic relation between any two records, e.g. event --source_document--> document. */
export const link = pgTable(
  "link",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id")
      .notNull()
      .references(() => family.id, { onDelete: "cascade" }),
    fromKind: text("from_kind").notNull(),
    fromId: uuid("from_id").notNull(),
    relation: text("relation").notNull(),
    toKind: text("to_kind").notNull(),
    toId: uuid("to_id").notNull(),
    attrs: jsonb("attrs").$type<Record<string, unknown>>().notNull().default({}),
    createdAt: createdAt(),
  },
  (t) => [
    index("link_from_idx").on(t.fromKind, t.fromId, t.relation),
    index("link_to_idx").on(t.toKind, t.toId, t.relation),
    uniqueIndex("link_unique_idx").on(t.fromKind, t.fromId, t.relation, t.toKind, t.toId),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    familyId: uuid("family_id"),
    userId: uuid("user_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: text("entity_id"),
    meta: jsonb("meta").$type<Record<string, unknown>>().notNull().default({}),
    at: timestamp("at", { withTimezone: true }).notNull().default(sql`now()`),
  },
  (t) => [index("audit_family_at_idx").on(t.familyId, t.at)],
);
