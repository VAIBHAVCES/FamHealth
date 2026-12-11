import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { z } from "zod";
import type { Db } from "../db";
import { appUser } from "../db/schema";
import { badRequest, notFound } from "../lib/errors";
import { getStorage } from "../lib/storage";
import type { Ctx } from "./context";

/**
 * Profile pictures live in the same private bucket as documents, under
 * `avatars/<userId>/<random>.<ext>`. The browser crops and shrinks photos to 256×256 WebP
 * before uploading, so each is tens of KB. A new key is used for every upload, so the
 * served URL changes with the photo and browsers can cache it.
 */
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const EXT: Record<string, string> = { "image/webp": "webp", "image/jpeg": "jpg", "image/png": "png" };
const MIME_BY_EXT = Object.fromEntries(Object.entries(EXT).map(([m, e]) => [e, m]));
export const AVATAR_URL_TTL_SECONDS = 60 * 60;

export const avatarUploadInput = z.object({
  mime: z.string().refine((m) => m in EXT, "Use a JPEG, PNG or WebP image"),
  sizeBytes: z.number().int().positive().max(MAX_AVATAR_BYTES, "Profile pictures must be 2 MB or smaller"),
});
export const avatarCompleteInput = z.object({ key: z.string().max(200) });

const prefix = (userId: string) => `avatars/${userId}/`;

/** The URL the app shows for a user: uploaded photo, then Google photo, then null (initials). */
export function avatarUrlFor(u: { id: string; avatarKey: string | null; avatarUrl: string | null }) {
  if (u.avatarKey) return `/api/users/${u.id}/avatar?v=${encodeURIComponent(u.avatarKey.slice(prefix(u.id).length))}`;
  return u.avatarUrl;
}

/** Step 1: a signed upload link for a fresh key. The signature fixes the size and type. */
export async function startAvatarUpload(ctx: Ctx, raw: unknown) {
  const input = avatarUploadInput.parse(raw);
  const key = `${prefix(ctx.userId)}${randomBytes(12).toString("base64url")}.${EXT[input.mime]}`;
  const uploadUrl = await getStorage().presignPut(key, input.mime, input.sizeBytes);
  return { key, uploadUrl };
}

/** Step 2: check the upload landed, save it on the user, and delete the previous photo. */
export async function completeAvatarUpload(ctx: Ctx, raw: unknown) {
  const { key } = avatarCompleteInput.parse(raw);
  if (!key.startsWith(prefix(ctx.userId)) || !/^[\w-]+\.(webp|jpg|png)$/.test(key.slice(prefix(ctx.userId).length))) {
    throw badRequest("Unknown upload");
  }
  const storage = getStorage();
  const info = await storage.inspect(key);
  if (!info) throw badRequest("The picture has not finished uploading");
  if (info.sizeBytes > MAX_AVATAR_BYTES) {
    await storage.delete(key);
    throw badRequest("Profile pictures must be 2 MB or smaller");
  }
  const [before] = await ctx.db.select({ avatarKey: appUser.avatarKey }).from(appUser).where(eq(appUser.id, ctx.userId));
  const [user] = await ctx.db.update(appUser).set({ avatarKey: key }).where(eq(appUser.id, ctx.userId)).returning();
  if (before?.avatarKey && before.avatarKey !== key) await storage.delete(before.avatarKey).catch(() => {});
  return { avatarUrl: avatarUrlFor(user) };
}

/** Removes an uploaded photo. Google users fall back to their Google photo. */
export async function removeAvatar(ctx: Ctx) {
  const [before] = await ctx.db.select({ avatarKey: appUser.avatarKey }).from(appUser).where(eq(appUser.id, ctx.userId));
  const [user] = await ctx.db.update(appUser).set({ avatarKey: null }).where(eq(appUser.id, ctx.userId)).returning();
  if (before?.avatarKey) await getStorage().delete(before.avatarKey).catch(() => {});
  return { avatarUrl: avatarUrlFor(user) };
}

/** A signed link to a user's uploaded photo, for any signed-in viewer. */
export async function avatarSignedUrl(db: Db, userId: string) {
  const [u] = await db.select({ avatarKey: appUser.avatarKey }).from(appUser).where(eq(appUser.id, userId));
  if (!u?.avatarKey) throw notFound("No profile picture");
  const ext = u.avatarKey.split(".").pop() ?? "";
  return getStorage().presignGet(u.avatarKey, {
    filename: `avatar.${ext}`,
    mime: MIME_BY_EXT[ext] ?? "application/octet-stream",
    inline: true,
    ttlSeconds: AVATAR_URL_TTL_SECONDS,
  });
}
