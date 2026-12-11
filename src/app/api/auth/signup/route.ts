import { getDb } from "@/server/db";
import { json, route } from "@/server/http/handler";
import { signUp } from "@/server/services/email-auth";

/** Creates an email/password account and emails a confirmation link. No session until confirmed. */
export const POST = route(async (req) => Response.json(await signUp(await getDb(), await json(req)), { status: 201 }));
