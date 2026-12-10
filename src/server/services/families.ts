import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { appUser, family, invite, member, membership } from "../db/schema";
import { badRequest, forbidden } from "../lib/errors";
import { requireMember, requireRole } from "./access";
import { audit } from "./audit";
import { canCreateFamily } from "./auth";
import type { Ctx } from "./context";

export async function listMyFamilies(ctx: Ctx) {
  return ctx.db
    .select({ id: family.id, name: family.name, role: membership.role })
    .from(membership)
    .innerJoin(family, eq(family.id, membership.familyId))
    .where(eq(membership.userId, ctx.userId))
    .orderBy(asc(family.createdAt));
}

export const createFamilyInput = z.object({
  name: z.string().trim().min(1).max(100),
  /** Also add the signed-in user as a tracked member. */
  addSelfAs: z.string().trim().min(1).max(100).optional(),
});

export async function createFamily(ctx: Ctx, input: z.infer<typeof createFamilyInput>) {
  if (!canCreateFamily(ctx.email)) throw forbidden("Ask your family owner to invite your Google email");
  return ctx.db.transaction(async (tx) => {
    const [f] = await tx.insert(family).values({ name: input.name, createdBy: ctx.userId }).returning();
    await tx.insert(membership).values({ familyId: f.id, userId: ctx.userId, role: "owner" });
    if (input.addSelfAs) {
      await tx.insert(member).values({ familyId: f.id, userId: ctx.userId, name: input.addSelfAs });
    }
    return f;
  });
}

export async function listMembers(ctx: Ctx, familyId: string) {
  await requireRole(ctx, familyId);
  return ctx.db
    .select()
    .from(member)
    .where(and(eq(member.familyId, familyId), isNull(member.deletedAt)))
    .orderBy(asc(member.createdAt));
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
  return requireMember(ctx, memberId);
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
