import { auditLog } from "../db/schema";
import type { Ctx } from "./context";

export async function audit(
  ctx: Ctx,
  familyId: string | null,
  action: string,
  entity: string,
  entityId: string | null,
  meta: Record<string, unknown> = {},
) {
  await ctx.db.insert(auditLog).values({ familyId, userId: ctx.userId, action, entity, entityId, meta });
}
