import { cookies } from "next/headers";
import { connection } from "next/server";
import { ZodError } from "zod";
import { getDb } from "../db";
import { HttpError, unauthorized } from "../lib/errors";
import { SESSION_COOKIE, validateSession } from "../services/auth";
import type { Ctx } from "../services/context";

const MUTATING = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/** Wraps a route handler: JSON errors, CSRF origin check, consistent status codes. */
export function route<A extends unknown[]>(fn: (req: Request, ...args: A) => Promise<Response>) {
  return async (req: Request, ...args: A): Promise<Response> => {
    // API responses are always per request. Must run outside the try so Next.js can
    // stop prerendering here instead of the catch turning it into a 500.
    await connection();
    try {
      if (MUTATING.has(req.method)) checkOrigin(req);
      return await fn(req, ...args);
    } catch (e) {
      if (e instanceof HttpError) return Response.json({ error: e.message, details: e.details }, { status: e.status });
      if (e instanceof ZodError) {
        return Response.json(
          { error: "Some fields are invalid", details: e.issues.map((i) => ({ field: i.path.join("."), message: i.message })) },
          { status: 400 },
        );
      }
      console.error(e);
      return Response.json({ error: "Something went wrong" }, { status: 500 });
    }
  };
}

function checkOrigin(req: Request) {
  const origin = req.headers.get("origin");
  if (!origin) return; // same-origin fetches from older browsers; SameSite=Lax cookie still applies
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  if (!host || new URL(origin).host !== host) throw new HttpError(403, "Cross-site request blocked");
}

/** The signed-in user's context, or 401. */
export async function requireCtx(): Promise<Ctx> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value; // read first: marks the route dynamic
  const db = await getDb();
  const user = await validateSession(db, token);
  if (!user) throw unauthorized();
  return { db, userId: user.id, email: user.email };
}

export async function json(req: Request): Promise<unknown> {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, "Expected a JSON body");
  }
}

export function searchParams(req: Request) {
  return Object.fromEntries(new URL(req.url).searchParams);
}

export async function setSessionCookie(token: string, expiresAt: Date) {
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}
