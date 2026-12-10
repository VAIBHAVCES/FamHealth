import { and, eq, isNull } from "drizzle-orm";
import { member, membership } from "../db/schema";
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

/** Loads a member and checks the caller's role in that member's family. */
export async function requireMember(ctx: Ctx, memberId: string, min: Role = "viewer") {
  const [row] = await ctx.db
    .select()
    .from(member)
    .where(and(eq(member.id, memberId), isNull(member.deletedAt)));
  if (!row) throw notFound("Member not found");
  try {
    await requireRole(ctx, row.familyId, min);
  } catch (e) {
    if (e instanceof Error && "status" in e && (e as { status: number }).status === 404) throw notFound("Member not found");
    throw e;
  }
  return row;
}
