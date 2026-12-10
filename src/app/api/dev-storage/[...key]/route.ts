import { getStorage, LocalDiskStorage } from "@/server/lib/storage";

/** Development-only stand-in for S3 signed URLs. 404 unless STORAGE_DRIVER=local outside production. */
type C = { params: Promise<{ key: string[] }> };

function storage() {
  if (process.env.NODE_ENV === "production" || process.env.STORAGE_DRIVER !== "local") return null;
  const s = getStorage();
  return s instanceof LocalDiskStorage ? s : null;
}

function check(s: LocalDiskStorage, method: string, key: string, url: URL) {
  return s.verify(method, key, Number(url.searchParams.get("exp")), url.searchParams.get("sig") ?? "");
}

export async function PUT(req: Request, { params }: C) {
  const s = storage();
  if (!s) return new Response("Not found", { status: 404 });
  const key = (await params).key.join("/");
  if (!check(s, "PUT", key, new URL(req.url))) return new Response("Expired or invalid link", { status: 403 });
  await s.write(key, new Uint8Array(await req.arrayBuffer()));
  return new Response(null, { status: 200 });
}

export async function GET(req: Request, { params }: C) {
  const s = storage();
  if (!s) return new Response("Not found", { status: 404 });
  const url = new URL(req.url);
  const key = (await params).key.join("/");
  if (!check(s, "GET", key, url)) return new Response("Expired or invalid link", { status: 403 });
  const bytes = await s.read(key);
  if (!bytes) return new Response("Not found", { status: 404 });
  const name = (url.searchParams.get("filename") ?? "file").replace(/[^\w.\- ]+/g, "_");
  return new Response(Buffer.from(bytes), {
    headers: {
      "content-type": url.searchParams.get("mime") ?? "application/octet-stream",
      "content-disposition": `${url.searchParams.get("inline") === "1" ? "inline" : "attachment"}; filename="${name}"`,
      "cache-control": "private, no-store",
    },
  });
}
