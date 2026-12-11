import { and, eq, inArray, isNull, ne, or } from "drizzle-orm";
import { family, member, membership } from "../db/schema";
import { forbidden, notFound } from "../lib/errors";
import type { Ctx } from "./context";

export type Role = "owner" | "member" | "viewer";
const RANK: Record<Role, number> = { viewer: 0, member: 1, owner: 2 };

/** Throws unless the user belongs to the family with at least `min` role. */
export async function requireRole(ctx: Ctx, familyId: string, min: Role = "viewer"): Promise<Role> {
  const [row] = await ctx.db
    .select({ role: membership.role })
    .from(membership)
    .where(and(eq(membership.familyId, familyId), eq(membership.userId, ctx.userId)));
  // Same response for "no such family" and "not yours", so ids can't be probed.
  if (!row) throw notFound("Family not found");
  if (RANK[row.role] < RANK[min]) throw forbidden(min === "owner" ? "Only the family owner can do this" : "Viewers cannot make changes");
  return row.role;
}

/** The caller's role in every family they belong to. */
export async function myRoles(ctx: Ctx): Promise<Map<string, Role>> {
  const rows = await ctx.db.select({ familyId: membership.familyId, role: membership.role }).from(membership).where(eq(membership.userId, ctx.userId));
  return new Map(rows.map((r) => [r.familyId, r.role]));
}

type MemberRow = typeof member.$inferSelect;

/**
 * A member's health data belongs to the person, not to one family.
 *
 * - Everyone in the member's home family (`member.familyId`) sees it, and editors there can
 *   change it, as before.
 * - A member who is a signed-in person (`member.userId`) is also visible to every family that
 *   person belongs to, read only.
 * - The person themselves can always view and edit their own records.
 */
export async function memberAccess(ctx: Ctx, m: MemberRow, roles?: Map<string, Role>): Promise<{ canView: boolean; canEdit: boolean; isOwner: boolean; isHomeFamily: boolean }> {
  roles ??= await myRoles(ctx);
  const home = roles.get(m.familyId);
  const isSelf = m.userId !== null && m.userId === ctx.userId;
  const canEdit = isSelf || (home !== undefined && RANK[home] >= RANK.member);
  const isOwner = home === "owner";
  const isHomeFamily = home !== undefined;
  if (isHomeFamily || isSelf) return { canView: true, canEdit, isOwner, isHomeFamily };
  if (!m.userId || roles.size === 0) return { canView: false, canEdit: false, isOwner: false, isHomeFamily };
  const [shared] = await ctx.db
    .select({ familyId: membership.familyId })
    .from(membership)
    .where(and(eq(membership.userId, m.userId), inArray(membership.familyId, [...roles.keys()])))
    .limit(1);
  return { canView: !!shared, canEdit: false, isOwner: false, isHomeFamily };
}

/** Loads a member and checks what the caller may do with them. */
export async function requireMember(ctx: Ctx, memberId: string, min: Role = "viewer") {
  const [row] = await ctx.db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), isNull(member.deletedAt)));
  if (!row) throw notFound("Member not found");
  const a = await memberAccess(ctx, row);
  // Same response for "no such member" and "not visible to you".
  if (!a.canView) throw notFound("Member not found");
  if (min === "member" && !a.canEdit) throw forbidden(a.isHomeFamily ? "Viewers cannot make changes" : `Only ${row.name}'s own family can change these records`);
  if (min === "owner" && !a.isOwner) throw forbidden("Only the family owner can do this");
  return row;
}

/**
 * Everyone shown in a family: the family's own members, plus the personal profile of every
 * signed-in person in the family whose profile lives in another family.
 */
export async function familyMembers(ctx: Ctx, familyId: string) {
  const inFamily = ctx.db.select({ userId: membership.userId }).from(membership).where(eq(membership.familyId, familyId));
  return ctx.db
    .select({ m: member, homeFamilyName: family.name })
    .from(member)
    .innerJoin(family, eq(family.id, member.familyId))
    .where(
      and(
        isNull(member.deletedAt),
        or(eq(member.familyId, familyId), and(ne(member.familyId, familyId), inArray(member.userId, inFamily))),
      ),
    )
    .orderBy(member.createdAt);
}

/** The signed-in user's own health profile, if they have one. */
export async function selfMember(ctx: Ctx) {
  const [row] = await ctx.db
    .select()
    .from(member)
    .where(and(eq(member.userId, ctx.userId), isNull(member.deletedAt)))
    .orderBy(member.createdAt)
    .limit(1);
  return row ?? null;
}
