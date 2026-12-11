import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { appUser, family, invite, member, membership } from "../db/schema";
import { badRequest } from "../lib/errors";
import { familyMembers, memberAccess, myRoles, requireMember, requireRole, selfMember } from "./access";
import { audit } from "./audit";
import type { Ctx } from "./context";

export async function listMyFamilies(ctx: Ctx) {
  return ctx.db
    .select({ id: family.id, name: family.name, role: membership.role })
    .from(membership)
    .innerJoin(family, eq(family.id, membership.familyId))
    .where(eq(membership.userId, ctx.userId))
    .orderBy(asc(family.createdAt));
}

/** Dashboard: every family the user is in, with the people shown in each. */
export async function dashboard(ctx: Ctx) {
  const families = await listMyFamilies(ctx);
  const withMembers = await Promise.all(
    families.map(async (f) => ({
      ...f,
      members: (await familyMembers(ctx, f.id)).map(({ m }) => ({ id: m.id, name: m.name, userId: m.userId })),
    })),
  );
  return { families: withMembers, self: await selfMember(ctx) };
}

export const createFamilyInput = z.object({
  name: z.string().trim().min(1).max(100),
  /** Also add the signed-in user as a tracked member. */
  addSelfAs: z.string().trim().min(1).max(100).optional(),
});

export async function createFamily(ctx: Ctx, input: z.infer<typeof createFamilyInput>) {
  // Anyone signed in can start a family. Their own health profile is created once, in the
  // first family that asks for it, and then shows up in every family they belong to.
  const self = input.addSelfAs ? await selfMember(ctx) : null;
  return ctx.db.transaction(async (tx) => {
    const [f] = await tx.insert(family).values({ name: input.name, createdBy: ctx.userId }).returning();
    await tx.insert(membership).values({ familyId: f.id, userId: ctx.userId, role: "owner" });
    if (input.addSelfAs && !self) {
      await tx.insert(member).values({ familyId: f.id, userId: ctx.userId, name: input.addSelfAs });
    }
    return f;
  });
}

/**
 * People shown in a family, each with what the caller may do. Profiles of signed-in people
 * that live in another family carry `sharedFrom` and are read only unless they are yours.
 */
export async function listMembers(ctx: Ctx, familyId: string) {
  await requireRole(ctx, familyId);
  const roles = await myRoles(ctx);
  const rows = await familyMembers(ctx, familyId);
  return Promise.all(
    rows.map(async ({ m, homeFamilyName }) => {
      const a = await memberAccess(ctx, m, roles);
      return { ...m, canEdit: a.canEdit, isOwner: a.isOwner, sharedFrom: m.familyId === familyId ? null : homeFamilyName };
    }),
  );
}

/** Creates the signed-in user's own health profile in one of their families. */
export async function createSelfMember(ctx: Ctx, input: { familyId: string; name: string }) {
  await requireRole(ctx, input.familyId);
  if (await selfMember(ctx)) throw badRequest("You already have a health profile");
  const [m] = await ctx.db.insert(member).values({ familyId: input.familyId, userId: ctx.userId, name: input.name }).returning();
  await audit(ctx, input.familyId, "create", "member", m.id, { self: true });
  return m;
}

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const memberInput = z.object({
  name: z.string().trim().min(1).max(100),
  dob: isoDate.nullable().optional(),
  sex: z.enum(["female", "male", "other"]).nullable().optional(),
  attrs: z.record(z.string(), z.unknown()).optional(),
});

export async function addMember(ctx: Ctx, familyId: string, input: z.infer<typeof memberInput>) {
  await requireRole(ctx, familyId, "member");
  const [m] = await ctx.db
    .insert(member)
    .values({ familyId, name: input.name, dob: input.dob ?? null, sex: input.sex ?? null, attrs: input.attrs ?? {} })
    .returning();
  await audit(ctx, familyId, "create", "member", m.id);
  return m;
}

export async function getMember(ctx: Ctx, memberId: string) {
  const m = await requireMember(ctx, memberId);
  const a = await memberAccess(ctx, m);
  return { ...m, canEdit: a.canEdit, isOwner: a.isOwner };
}

export async function updateMember(ctx: Ctx, memberId: string, input: Partial<z.infer<typeof memberInput>>) {
  const m = await requireMember(ctx, memberId, "member");
  const [updated] = await ctx.db
    .update(member)
    .set({
      ...(input.name !== undefined && { name: input.name }),
      ...(input.dob !== undefined && { dob: input.dob }),
      ...(input.sex !== undefined && { sex: input.sex }),
      ...(input.attrs !== undefined && { attrs: { ...m.attrs, ...input.attrs } }),
      updatedAt: new Date(),
    })
    .where(eq(member.id, memberId))
    .returning();
  await audit(ctx, m.familyId, "update", "member", memberId);
  return updated;
}

export async function deleteMember(ctx: Ctx, memberId: string) {
  const m = await requireMember(ctx, memberId, "owner");
  await ctx.db.update(member).set({ deletedAt: new Date() }).where(eq(member.id, memberId));
  await audit(ctx, m.familyId, "delete", "member", memberId);
}

// ---------- people with access ----------

export async function listAccess(ctx: Ctx, familyId: string) {
  await requireRole(ctx, familyId);
  const users = await ctx.db
    .select({ userId: appUser.id, email: appUser.email, name: appUser.name, role: membership.role })
    .from(membership)
    .innerJoin(appUser, eq(appUser.id, membership.userId))
    .where(eq(membership.familyId, familyId));
  const invites = await ctx.db
    .select()
    .from(invite)
    .where(and(eq(invite.familyId, familyId), isNull(invite.acceptedAt)));
  return { users, invites };
}

export const inviteInput = z.object({
  email: z.email().transform((s) => s.trim().toLowerCase()),
  role: z.enum(["owner", "member", "viewer"]).default("member"),
});

export async function createInvite(ctx: Ctx, familyId: string, input: z.infer<typeof inviteInput>) {
  await requireRole(ctx, familyId, "owner");
  const [existing] = await ctx.db
    .select({ userId: appUser.id })
    .from(appUser)
    .innerJoin(membership, and(eq(membership.userId, appUser.id), eq(membership.familyId, familyId)))
    .where(eq(appUser.email, input.email));
  if (existing) throw badRequest("That person already has access");
  const [inv] = await ctx.db
    .insert(invite)
    .values({ familyId, email: input.email, role: input.role, invitedBy: ctx.userId })
    .onConflictDoUpdate({ target: [invite.familyId, invite.email], set: { role: input.role, acceptedAt: null } })
    .returning();
  // If they have already signed in once, give access right away.
  const [user] = await ctx.db.select().from(appUser).where(eq(appUser.email, input.email));
  if (user) {
    await ctx.db.insert(membership).values({ familyId, userId: user.id, role: input.role }).onConflictDoNothing();
    await ctx.db.update(invite).set({ acceptedAt: new Date() }).where(eq(invite.id, inv.id));
  }
  await audit(ctx, familyId, "invite", "invite", inv.id, { email: input.email, role: input.role });
  return inv;
}

export async function revokeInvite(ctx: Ctx, familyId: string, inviteId: string) {
  await requireRole(ctx, familyId, "owner");
  await ctx.db.delete(invite).where(and(eq(invite.id, inviteId), eq(invite.familyId, familyId)));
}

export async function removeAccess(ctx: Ctx, familyId: string, userId: string) {
  await requireRole(ctx, familyId, "owner");
  if (userId === ctx.userId) throw badRequest("You cannot remove yourself");
  await ctx.db.delete(membership).where(and(eq(membership.familyId, familyId), eq(membership.userId, userId)));
  await audit(ctx, familyId, "remove_access", "membership", userId);
}
