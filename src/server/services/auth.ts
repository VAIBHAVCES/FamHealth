import { createHash, randomBytes } from "node:crypto";
import { and, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../db";
import { appUser, invite, membership, session } from "../db/schema";

export const SESSION_COOKIE = "fh_session";
const SESSION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createSession(db: Db, userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * DAY_MS);
  await db.insert(session).values({ id: hashToken(token), userId, expiresAt });
  return { token, expiresAt };
}

/** Returns the signed-in user for a cookie token, extending the session when it is half used. */
export async function validateSession(db: Db, token: string | undefined | null) {
  if (!token) return null;
  const id = hashToken(token);
  const [row] = await db
    .select({ s: session, u: appUser })
    .from(session)
    .innerJoin(appUser, eq(appUser.id, session.userId))
    .where(eq(session.id, id));
  if (!row) return null;
  if (row.s.expiresAt.getTime() < Date.now()) {
    await db.delete(session).where(eq(session.id, id));
    return null;
  }
  if (row.s.expiresAt.getTime() - Date.now() < (SESSION_DAYS / 2) * DAY_MS) {
    await db
      .update(session)
      .set({ expiresAt: new Date(Date.now() + SESSION_DAYS * DAY_MS) })
      .where(eq(session.id, id));
  }
  return row.u;
}

export async function deleteSession(db: Db, token: string) {
  await db.delete(session).where(eq(session.id, hashToken(token)));
}

export type GoogleProfile = { sub: string; email: string; name?: string; picture?: string };

/**
 * Creates or updates the user for a verified Google identity, then accepts pending invites.
 * Google proves the email, so an existing email/password account with that address is linked.
 * If that account had never verified its email, its password is cleared: someone else may
 * have registered the address, and they must not keep a way in.
 */
export async function upsertGoogleUser(db: Db, p: GoogleProfile) {
  const email = p.email.trim().toLowerCase();
  const [user] = await db
    .insert(appUser)
    .values({ googleSub: p.sub, email, name: p.name ?? null, avatarUrl: p.picture ?? null, emailVerifiedAt: new Date() })
    .onConflictDoUpdate({
      target: appUser.email,
      set: {
        googleSub: p.sub,
        name: sql`coalesce(${p.name ?? null}::text, ${appUser.name})`,
        avatarUrl: p.picture ?? null,
        passwordHash: sql`case when ${appUser.emailVerifiedAt} is null then null else ${appUser.passwordHash} end`,
        emailVerifiedAt: sql`coalesce(${appUser.emailVerifiedAt}, now())`,
      },
    })
    .returning();
  await acceptInvites(db, user.id, email);
  return user;
}

export async function acceptInvites(db: Db, userId: string, email: string) {
  const pending = await db
    .select()
    .from(invite)
    .where(and(sql`lower(${invite.email}) = ${email.toLowerCase()}`, isNull(invite.acceptedAt)));
  for (const inv of pending) {
    await db
      .insert(membership)
      .values({ familyId: inv.familyId, userId, role: inv.role })
      .onConflictDoNothing();
    await db.update(invite).set({ acceptedAt: new Date() }).where(eq(invite.id, inv.id));
  }
}

/** Only these Google accounts may create a new family. Everyone else needs an invite. */
export function canCreateFamily(email: string) {
  const list = (process.env.OWNER_EMAILS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  return list.includes(email.toLowerCase());
}
