import { Ajv, type ValidateFunction } from "ajv";
import addFormatsImport from "ajv-formats";
import { and, eq, isNull, or } from "drizzle-orm";
import type { Db } from "../db";
import { BUILTIN_EVENT_TYPES } from "../db/event-types.seed";
import { eventType } from "../db/schema";
import { badRequest } from "../lib/errors";

type EventTypeRow = typeof eventType.$inferSelect;

// ajv-formats ships CJS; normalise the default export across bundlers.
const addFormats = ((addFormatsImport as unknown as { default?: unknown }).default ?? addFormatsImport) as (a: Ajv) => Ajv;
const ajv = addFormats(new Ajv({ allErrors: true, useDefaults: true, strict: false }));
const validators = new Map<string, ValidateFunction>();

/** Inserts built-in types that are missing. Safe to run on every deploy. */
export async function seedEventTypes(db: Db) {
  for (const t of BUILTIN_EVENT_TYPES) {
    await db
      .insert(eventType)
      .values({ key: t.key, version: t.version, label: t.label, schema: t.schema, ui: t.ui })
      .onConflictDoUpdate({
        target: [eventType.key, eventType.version],
        set: { label: t.label, schema: t.schema, ui: t.ui },
      });
  }
}

/** Latest version of each type visible to a family (built-ins plus the family's own). */
export async function listEventTypes(db: Db, familyId: string) {
  const rows = await db
    .select()
    .from(eventType)
    .where(or(isNull(eventType.familyId), eq(eventType.familyId, familyId)));
  const latest = new Map<string, EventTypeRow>();
  for (const r of rows) {
    const cur = latest.get(r.key);
    if (!cur || r.version > cur.version) latest.set(r.key, r);
  }
  return [...latest.values()].sort((a, b) => a.label.localeCompare(b.label));
}

export async function getEventType(db: Db, familyId: string, key: string, version?: number) {
  if (version !== undefined) {
    const [row] = await db
      .select()
      .from(eventType)
      .where(
        and(
          eq(eventType.key, key),
          eq(eventType.version, version),
          or(isNull(eventType.familyId), eq(eventType.familyId, familyId)),
        ),
      );
    if (!row) throw badRequest(`Unknown record type ${key} v${version}`);
    return row;
  }
  const all = await listEventTypes(db, familyId);
  const row = all.find((t) => t.key === key);
  if (!row) throw badRequest(`Unknown record type ${key}`);
  return row;
}

/** Validates (and fills defaults into) a copy of `data`. Throws 400 with field errors. */
export function validateEventData(t: EventTypeRow, data: unknown): Record<string, unknown> {
  const cacheKey = `${t.familyId ?? "*"}:${t.key}@${t.version}`;
  let validate = validators.get(cacheKey);
  if (!validate) {
    validate = ajv.compile(t.schema);
    validators.set(cacheKey, validate);
  }
  const copy = structuredClone(data ?? {}) as Record<string, unknown>;
  if (!validate(copy)) {
    const errors = (validate.errors ?? []).map((e) => ({
      field: e.instancePath.replace(/^\//, "").replace(/\//g, ".") || (e.params as { missingProperty?: string }).missingProperty || "",
      message: e.message ?? "is invalid",
    }));
    throw badRequest("Some fields are invalid", errors);
  }
  return copy;
}

/** "Sugar {value} {unit}" + data → "Sugar 142 mg/dL". Missing fields are dropped. */
export function renderTitle(template: string | undefined, label: string, data: Record<string, unknown>) {
  if (!template) return label;
  const out = template
    .replace(/\{(\w+)\}/g, (_, k: string) => {
      const v = data[k];
      return v === undefined || v === null ? "" : String(v);
    })
    .replace(/\s+/g, " ")
    .replace(/[:\s]+$/, "")
    .trim();
  return out || label;
}
