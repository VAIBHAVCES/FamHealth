import { eq } from "drizzle-orm";
import { appUser } from "@/server/db/schema";
import { requireCtx, route } from "@/server/http/handler";
import { canCreateFamily } from "@/server/services/auth";
import { avatarUrlFor } from "@/server/services/avatars";
import { listMyFamilies } from "@/server/services/families";

export const GET = route(async () => {
  const ctx = await requireCtx();
  const [user] = await ctx.db.select().from(appUser).where(eq(appUser.id, ctx.userId));
  return Response.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      avatarUrl: avatarUrlFor(user),
      hasUploadedAvatar: !!user.avatarKey,
      hasPassword: !!user.passwordHash,
    },
    families: await listMyFamilies(ctx),
    canCreateFamily: canCreateFamily(user.email),
  });
});
