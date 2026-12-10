import { eq } from "drizzle-orm";
import { appUser } from "@/server/db/schema";
import { requireCtx, route } from "@/server/http/handler";
import { canCreateFamily } from "@/server/services/auth";
import { listMyFamilies } from "@/server/services/families";

export const GET = route(async () => {
  const ctx = await requireCtx();
  const [user] = await ctx.db.select().from(appUser).where(eq(appUser.id, ctx.userId));
  return Response.json({
    user: { id: user.id, email: user.email, name: user.name, avatarUrl: user.avatarUrl },
    families: await listMyFamilies(ctx),
    canCreateFamily: canCreateFamily(user.email),
  });
});
