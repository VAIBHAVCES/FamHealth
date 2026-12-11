import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt, sql } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { appUser, authToken, session } from "../db/schema";
import { HttpError, badRequest } from "../lib/errors";
import { appUrl, getMailer, linkMail } from "../lib/mail";
import { acceptInvites } from "./auth";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, len: number, opts: object) => Promise<Buffer>;

// OWASP-recommended scrypt cost (N=2^17, r=8, p=1) needs 128 MB; 2^15 keeps memory at 32 MB,
// which suits small serverless functions and is still well above the minimum guidance.
const SCRYPT = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };
const KEY_LEN = 32;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password.normalize("NFKC"), salt, KEY_LEN, SCRYPT);
  return `scrypt$${SCRYPT.N}$${SCRYPT.r}$${SCRYPT.p}$${salt.toString("base64")}$${key.toString("base64")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [alg, n, r, p, salt, key] = stored.split("$");
  if (alg !== "scrypt") return false;
  const expected = Buffer.from(key, "base64");
  const actual = await scryptAsync(password.normalize("NFKC"), Buffer.from(salt, "base64"), expected.length, {
    N: Number(n),
    r: Number(r),
    p: Number(p),
    maxmem: SCRYPT.maxmem,
  });
  return timingSafeEqual(actual, expected);
}

// Compared against when the email is unknown, so a wrong email takes as long as a wrong password.
let dummyHash: Promise<string> | null = null;

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address").max(254));
const password = z.string().min(8, "Use at least 8 characters").max(200, "Use at most 200 characters");

export const signUpInput = z.object({ email, password, name: z.string().trim().min(1, "Enter your name").max(100) });
export const signInInput = z.object({ email, password: z.string().min(1).max(200) });
export const emailOnlyInput = z.object({ email });
export const resetInput = z.object({ token: z.string().min(10).max(200), password });

const TOKEN_TTL_MS = { verify_email: 24 * 60 * 60 * 1000, reset_password: 60 * 60 * 1000 } as const;
const RESEND_COOLDOWN_MS = 60 * 1000;
type TokenKind = keyof typeof TOKEN_TTL_MS;

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

/** Issues a single-use link token, unless one of this kind was sent in the last minute. */
async function issueToken(db: Db, userId: string, kind: TokenKind) {
  const [recent] = await db
    .select({ id: authToken.id })
    .from(authToken)
    .where(and(eq(authToken.userId, userId), eq(authToken.kind, kind), gt(authToken.createdAt, new Date(Date.now() - RESEND_COOLDOWN_MS))));
  if (recent) return null;
  await db.delete(authToken).where(and(eq(authToken.userId, userId), eq(authToken.kind, kind)));
  const token = randomBytes(32).toString("base64url");
  await db.insert(authToken).values({ id: hashToken(token), userId, kind, expiresAt: new Date(Date.now() + TOKEN_TTL_MS[kind]) });
  return token;
}

/** Looks up and deletes a token. Returns the user id, or null when unknown or expired. */
async function consumeToken(db: Db, token: string, kind: TokenKind) {
  const [row] = await db
    .delete(authToken)
    .where(and(eq(authToken.id, hashToken(token)), eq(authToken.kind, kind)))
    .returning();
  if (!row || row.expiresAt.getTime() < Date.now()) return null;
  return row.userId;
}

async function sendVerification(db: Db, user: { id: string; email: string }) {
  const token = await issueToken(db, user.id, "verify_email");
  if (!token) return;
  await getMailer().send(
    linkMail(
      user.email,
      "Confirm your FamHealth email",
      "Thanks for signing up for FamHealth. Confirm this is your email address to finish creating your account.",
      "Confirm email",
      appUrl(`/api/auth/verify?token=${token}`),
      "This link works for 24 hours. If you did not sign up, you can ignore this email.",
    ),
  );
}

const findByEmail = async (db: Db, e: string) => (await db.select().from(appUser).where(sql`lower(${appUser.email}) = ${e}`))[0];

/**
 * Creates an email/password account and sends a confirmation link. The account cannot sign in
 * until the email is confirmed. An unconfirmed account can be claimed again by whoever owns the
 * inbox, so nobody can block an address by registering it first.
 */
export async function signUp(db: Db, raw: unknown) {
  const input = signUpInput.parse(raw);
  const existing = await findByEmail(db, input.email);
  if (existing?.emailVerifiedAt) {
    throw new HttpError(
      409,
      existing.passwordHash
        ? "An account with this email already exists. Sign in instead."
        : "This email already uses Google sign-in. Continue with Google, or use Forgot password to add a password.",
    );
  }
  const passwordHash = await hashPassword(input.password);
  const [user] = existing
    ? await db.update(appUser).set({ passwordHash, name: input.name }).where(eq(appUser.id, existing.id)).returning()
    : await db.insert(appUser).values({ email: input.email, name: input.name, passwordHash }).returning();
  await sendVerification(db, user);
  return { email: user.email };
}

/** Confirms the email behind a link. Returns the user so the caller can start a session. */
export async function verifyEmail(db: Db, token: string) {
  const userId = await consumeToken(db, token, "verify_email");
  if (!userId) return null;
  const [user] = await db
    .update(appUser)
    .set({ emailVerifiedAt: sql`coalesce(${appUser.emailVerifiedAt}, now())` })
    .where(eq(appUser.id, userId))
    .returning();
  await acceptInvites(db, user.id, user.email);
  return user;
}

export async function signIn(db: Db, raw: unknown) {
  const input = signInInput.parse(raw);
  const user = await findByEmail(db, input.email);
  if (!user?.passwordHash) {
    dummyHash ??= hashPassword("not-a-real-password");
    await verifyPassword(input.password, await dummyHash);
    throw new HttpError(401, "Wrong email or password");
  }
  if (!(await verifyPassword(input.password, user.passwordHash))) throw new HttpError(401, "Wrong email or password");
  if (!user.emailVerifiedAt) {
    await sendVerification(db, user);
    throw new HttpError(403, "Please confirm your email first. We have sent you a new link.", { code: "email_not_verified" });
  }
  return user;
}

/** Always succeeds, so the response does not reveal whether an account exists. */
export async function resendVerification(db: Db, raw: unknown) {
  const { email: e } = emailOnlyInput.parse(raw);
  const user = await findByEmail(db, e);
  if (user && !user.emailVerifiedAt && user.passwordHash) await sendVerification(db, user);
}

/** Always succeeds. Google-only accounts can use this to add a password. */
export async function requestPasswordReset(db: Db, raw: unknown) {
  const { email: e } = emailOnlyInput.parse(raw);
  const user = await findByEmail(db, e);
  if (!user) return;
  const token = await issueToken(db, user.id, "reset_password");
  if (!token) return;
  await getMailer().send(
    linkMail(
      user.email,
      "Reset your FamHealth password",
      "Someone asked to set a new password for your FamHealth account.",
      "Choose a new password",
      appUrl(`/reset-password?token=${token}`),
      "This link works for 1 hour. If it was not you, ignore this email and your password stays the same.",
    ),
  );
}

/** Sets a new password, signs out every other device, and confirms the email (the link proved it). */
export async function resetPassword(db: Db, raw: unknown) {
  const input = resetInput.parse(raw);
  const userId = await consumeToken(db, input.token, "reset_password");
  if (!userId) throw badRequest("This reset link has expired or was already used. Ask for a new one.");
  const [user] = await db
    .update(appUser)
    .set({ passwordHash: await hashPassword(input.password), emailVerifiedAt: sql`coalesce(${appUser.emailVerifiedAt}, now())` })
    .where(eq(appUser.id, userId))
    .returning();
  await db.delete(session).where(eq(session.userId, user.id));
  await acceptInvites(db, user.id, user.email);
  return user;
}
