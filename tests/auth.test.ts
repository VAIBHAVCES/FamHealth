import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Db } from "@/server/db";
import { appUser, membership } from "@/server/db/schema";
import { HttpError } from "@/server/lib/errors";
import { MemoryMailer, setMailer } from "@/server/lib/mail";
import type { MemoryStorage } from "@/server/lib/storage";
import { upsertGoogleUser } from "@/server/services/auth";
import { avatarUrlFor, completeAvatarUpload, removeAvatar, startAvatarUpload } from "@/server/services/avatars";
import {
  hashPassword,
  requestPasswordReset,
  resendVerification,
  resetPassword,
  signIn,
  signUp,
  verifyEmail,
  verifyPassword,
} from "@/server/services/email-auth";
import { createFamily, createInvite } from "@/server/services/families";
import { makeUser, setupTestDb } from "./helpers";

process.env.OWNER_EMAILS = "owner@example.com";

let db: Db;
let storage: MemoryStorage;
let mailer: MemoryMailer;

beforeEach(async () => {
  ({ db, storage } = await setupTestDb());
  mailer = new MemoryMailer();
  setMailer(mailer);
});

const status = async (p: Promise<unknown>) => {
  try {
    await p;
    return 200;
  } catch (e) {
    if (e instanceof HttpError) return e.status;
    if ((e as Error).name === "ZodError") return 400;
    throw e;
  }
};

const lastToken = () => {
  const m = mailer.sent.at(-1)!.text.match(/token=([\w-]+)/);
  return m![1];
};

describe("passwords", () => {
  it("hashes and verifies", async () => {
    const h = await hashPassword("correct horse");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse", h)).toBe(true);
    expect(await verifyPassword("wrong horse", h)).toBe(false);
  });
});

describe("email sign-up", () => {
  it("requires confirming the email before signing in", async () => {
    await signUp(db, { name: "Asha", email: "Asha@Example.com", password: "password123" });
    expect(mailer.sent).toHaveLength(1);
    expect(mailer.sent[0].to).toBe("asha@example.com");
    expect(await status(signIn(db, { email: "asha@example.com", password: "password123" }))).toBe(403);

    const user = await verifyEmail(db, lastToken());
    expect(user?.emailVerifiedAt).toBeTruthy();
    const signedIn = await signIn(db, { email: "asha@example.com", password: "password123" });
    expect(signedIn.id).toBe(user!.id);
    expect(await status(signIn(db, { email: "asha@example.com", password: "nope-nope" }))).toBe(401);
    expect(await status(signIn(db, { email: "nobody@example.com", password: "nope-nope" }))).toBe(401);
  });

  it("links are single use", async () => {
    await signUp(db, { name: "A", email: "a@example.com", password: "password123" });
    const token = lastToken();
    expect(await verifyEmail(db, token)).not.toBeNull();
    expect(await verifyEmail(db, token)).toBeNull();
  });

  it("rejects short passwords and bad emails", async () => {
    expect(await status(signUp(db, { name: "A", email: "a@example.com", password: "short" }))).toBe(400);
    expect(await status(signUp(db, { name: "A", email: "not-an-email", password: "password123" }))).toBe(400);
  });

  it("refuses to sign up over a confirmed or Google account", async () => {
    await makeUser(db, "g@example.com");
    expect(await status(signUp(db, { name: "G", email: "g@example.com", password: "password123" }))).toBe(409);
  });

  it("lets the inbox owner reclaim an unconfirmed sign-up, and the squatter's password stops working", async () => {
    await signUp(db, { name: "Squatter", email: "v@example.com", password: "squatter-pw" });
    mailer.sent = [];
    await new Promise((r) => setTimeout(r, 0));
    // Cooldown blocks a second email within a minute; clear tokens to simulate time passing.
    await db.execute("delete from auth_token");
    await signUp(db, { name: "Victim", email: "v@example.com", password: "victim-pw-1" });
    await verifyEmail(db, lastToken());
    expect(await status(signIn(db, { email: "v@example.com", password: "squatter-pw" }))).toBe(401);
    expect((await signIn(db, { email: "v@example.com", password: "victim-pw-1" })).name).toBe("Victim");
  });

  it("does not accept invites until the email is confirmed", async () => {
    const owner = await makeUser(db, "owner@example.com");
    const fam = await createFamily(owner, { name: "Fam", addSelfAs: "Owner" });
    await createInvite(owner, fam.id, { email: "kid@example.com", role: "member" });
    await signUp(db, { name: "Kid", email: "kid@example.com", password: "password123" });
    const [u] = await db.select().from(appUser).where(eq(appUser.email, "kid@example.com"));
    expect(await db.select().from(membership).where(eq(membership.userId, u.id))).toHaveLength(0);
    await verifyEmail(db, lastToken());
    expect(await db.select().from(membership).where(eq(membership.userId, u.id))).toHaveLength(1);
  });

  it("Google sign-in clears the password of an unconfirmed account with the same email", async () => {
    await signUp(db, { name: "Squatter", email: "x@example.com", password: "squatter-pw" });
    await upsertGoogleUser(db, { sub: "g-x", email: "x@example.com", name: "Real X" });
    const [u] = await db.select().from(appUser).where(eq(appUser.email, "x@example.com"));
    expect(u.passwordHash).toBeNull();
    expect(u.emailVerifiedAt).toBeTruthy();
  });

  it("Google sign-in keeps the password of a confirmed account", async () => {
    await signUp(db, { name: "Y", email: "y@example.com", password: "password123" });
    await verifyEmail(db, lastToken());
    await upsertGoogleUser(db, { sub: "g-y", email: "y@example.com" });
    expect((await signIn(db, { email: "y@example.com", password: "password123" })).googleSub).toBe("g-y");
  });

  it("resend is quiet for unknown emails", async () => {
    await resendVerification(db, { email: "ghost@example.com" });
    expect(mailer.sent).toHaveLength(0);
  });
});

describe("password reset", () => {
  it("sets a new password, confirms the email and works for Google-only accounts", async () => {
    await makeUser(db, "g@example.com");
    await requestPasswordReset(db, { email: "g@example.com" });
    const user = await resetPassword(db, { token: lastToken(), password: "brand-new-pw" });
    expect(user.passwordHash).toBeTruthy();
    expect((await signIn(db, { email: "g@example.com", password: "brand-new-pw" })).id).toBe(user.id);
  });

  it("rejects used tokens and is quiet for unknown emails", async () => {
    await requestPasswordReset(db, { email: "ghost@example.com" });
    expect(mailer.sent).toHaveLength(0);
    await makeUser(db, "g@example.com");
    await requestPasswordReset(db, { email: "g@example.com" });
    const token = lastToken();
    await resetPassword(db, { token, password: "brand-new-pw" });
    expect(await status(resetPassword(db, { token, password: "another-pw-1" }))).toBe(400);
  });
});

describe("profile pictures", () => {
  it("prefers an uploaded photo over the Google one and cleans up replaced photos", async () => {
    const g = await upsertGoogleUser(db, { sub: "g1", email: "pic@example.com", picture: "https://lh3.googleusercontent.com/a/x" });
    const ctx = { db, userId: g.id, email: g.email };
    expect(avatarUrlFor(g)).toBe("https://lh3.googleusercontent.com/a/x");

    const first = await startAvatarUpload(ctx, { mime: "image/webp", sizeBytes: 1000 });
    expect(first.key.startsWith(`avatars/${g.id}/`)).toBe(true);
    expect(await status(completeAvatarUpload(ctx, { key: first.key }))).toBe(400); // not uploaded yet
    storage.objects.set(first.key, new Uint8Array(1000));
    const done = await completeAvatarUpload(ctx, { key: first.key });
    expect(done.avatarUrl).toMatch(new RegExp(`^/api/users/${g.id}/avatar\\?v=`));

    const second = await startAvatarUpload(ctx, { mime: "image/png", sizeBytes: 500 });
    storage.objects.set(second.key, new Uint8Array(500));
    await completeAvatarUpload(ctx, { key: second.key });
    expect(storage.objects.has(first.key)).toBe(false);

    const removed = await removeAvatar(ctx);
    expect(removed.avatarUrl).toBe("https://lh3.googleusercontent.com/a/x");
    expect(storage.objects.has(second.key)).toBe(false);
  });

  it("rejects other users' keys, wrong types and big files", async () => {
    const a = await makeUser(db, "a@example.com");
    const b = await makeUser(db, "b@example.com");
    const up = await startAvatarUpload(b, { mime: "image/jpeg", sizeBytes: 10 });
    storage.objects.set(up.key, new Uint8Array(10));
    expect(await status(completeAvatarUpload(a, { key: up.key }))).toBe(400);
    expect(await status(startAvatarUpload(a, { mime: "image/svg+xml", sizeBytes: 10 }))).toBe(400);
    expect(await status(startAvatarUpload(a, { mime: "image/png", sizeBytes: 3 * 1024 * 1024 }))).toBe(400);
  });
});
