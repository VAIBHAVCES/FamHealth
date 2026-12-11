import { createHash, createHmac } from "node:crypto";

/**
 * Object storage behind a small interface so the provider can change (Supabase Storage's
 * S3 endpoint now, Cloudflare R2 later) with a config change only.
 */
export interface Storage {
  presignPut(key: string, mime: string, sizeBytes: number): Promise<string>;
  presignGet(key: string, opts: { filename: string; mime: string; inline: boolean; ttlSeconds?: number }): Promise<string>;
  /** Size and SHA-256 of a stored object, or null if absent. Reads the whole object. */
  inspect(key: string): Promise<{ sizeBytes: number; sha256: string } | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
}

const URL_TTL_SECONDS = 300;

class S3Storage implements Storage {
  private clientPromise: Promise<import("@aws-sdk/client-s3").S3Client>;
  constructor(private bucket: string) {
    this.clientPromise = import("@aws-sdk/client-s3").then(
      ({ S3Client }) =>
        new S3Client({
          region: process.env.S3_REGION ?? "auto",
          endpoint: process.env.S3_ENDPOINT,
          forcePathStyle: true,
          credentials: {
            accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
            secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
          },
        }),
    );
  }

  async presignPut(key: string, mime: string, sizeBytes: number) {
    const [{ PutObjectCommand }, { getSignedUrl }] = await Promise.all([
      import("@aws-sdk/client-s3"),
      import("@aws-sdk/s3-request-presigner"),
    ]);
    const cmd = new PutObjectCommand({ Bucket: this.bucket, Key: key, ContentType: mime, ContentLength: sizeBytes });
    return getSignedUrl(await this.clientPromise, cmd, { expiresIn: URL_TTL_SECONDS });
  }

  async presignGet(key: string, opts: { filename: string; mime: string; inline: boolean; ttlSeconds?: number }) {
    const [{ GetObjectCommand }, { getSignedUrl }] = await Promise.all([
      import("@aws-sdk/client-s3"),
      import("@aws-sdk/s3-request-presigner"),
    ]);
    const safe = opts.filename.replace(/[^\w.\- ]+/g, "_");
    const cmd = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ResponseContentType: opts.mime,
      ResponseContentDisposition: `${opts.inline ? "inline" : "attachment"}; filename="${safe}"`,
    });
    return getSignedUrl(await this.clientPromise, cmd, { expiresIn: opts.ttlSeconds ?? URL_TTL_SECONDS });
  }

  async exists(key: string) {
    const { HeadObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      await (await this.clientPromise).send(new HeadObjectCommand({ Bucket: this.bucket, Key: key }));
      return true;
    } catch (e) {
      const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404 || status === 403) return false;
      throw e;
    }
  }

  async inspect(key: string) {
    const { GetObjectCommand } = await import("@aws-sdk/client-s3");
    try {
      const res = await (await this.clientPromise).send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      const bytes = await res.Body!.transformToByteArray();
      return { sizeBytes: bytes.byteLength, sha256: createHash("sha256").update(bytes).digest("hex") };
    } catch (e) {
      const status = (e as { $metadata?: { httpStatusCode?: number } }).$metadata?.httpStatusCode;
      if (status === 404) return null;
      throw e;
    }
  }

  async delete(key: string) {
    const { DeleteObjectCommand } = await import("@aws-sdk/client-s3");
    await (await this.clientPromise).send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

/** In-memory storage for tests. */
export class MemoryStorage implements Storage {
  objects = new Map<string, Uint8Array>();
  async presignPut(key: string) {
    return `memory://put/${key}`;
  }
  async presignGet(key: string) {
    return `memory://get/${key}`;
  }
  async exists(key: string) {
    return this.objects.has(key);
  }
  async inspect(key: string) {
    const b = this.objects.get(key);
    return b ? { sizeBytes: b.byteLength, sha256: createHash("sha256").update(b).digest("hex") } : null;
  }
  async delete(key: string) {
    this.objects.delete(key);
  }
}

/**
 * Development only: keeps files on local disk under ./.local-storage and serves them through
 * /api/dev-storage with HMAC-signed, expiring URLs. Refuses to run in production.
 */
export class LocalDiskStorage implements Storage {
  private root = process.env.LOCAL_STORAGE_DIR ?? ".local-storage";
  private secret = process.env.SESSION_SECRET ?? "dev-only-secret";

  private async path(key: string) {
    const { join, resolve } = await import("node:path");
    const p = resolve(join(this.root, key));
    if (!p.startsWith(resolve(this.root))) throw new Error("Bad key");
    return p;
  }
  sign(method: string, key: string, exp: number) {
    return createHmac("sha256", this.secret).update(`${method}:${key}:${exp}`).digest("hex");
  }
  verify(method: string, key: string, exp: number, sig: string) {
    return exp > Date.now() / 1000 && this.sign(method, key, exp) === sig;
  }
  private url(method: string, key: string, extra = "", ttl = URL_TTL_SECONDS) {
    const exp = Math.floor(Date.now() / 1000) + ttl;
    return `/api/dev-storage/${key}?exp=${exp}&sig=${this.sign(method, key, exp)}${extra}`;
  }
  async presignPut(key: string) {
    return this.url("PUT", key);
  }
  async presignGet(key: string, opts: { filename: string; mime: string; inline: boolean; ttlSeconds?: number }) {
    const q = new URLSearchParams({ filename: opts.filename, mime: opts.mime, inline: opts.inline ? "1" : "0" });
    return this.url("GET", key, `&${q}`, opts.ttlSeconds);
  }
  async read(key: string) {
    const { readFile } = await import("node:fs/promises");
    try {
      return new Uint8Array(await readFile(await this.path(key)));
    } catch {
      return null;
    }
  }
  async write(key: string, bytes: Uint8Array) {
    const { mkdir, writeFile } = await import("node:fs/promises");
    const { dirname } = await import("node:path");
    const p = await this.path(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, bytes, { flag: "wx" }).catch((e) => {
      if ((e as NodeJS.ErrnoException).code !== "EEXIST") throw e; // originals are never overwritten
    });
  }
  async exists(key: string) {
    return (await this.read(key)) !== null;
  }
  async inspect(key: string) {
    const b = await this.read(key);
    return b ? { sizeBytes: b.byteLength, sha256: createHash("sha256").update(b).digest("hex") } : null;
  }
  async delete(key: string) {
    const { rm } = await import("node:fs/promises");
    await rm(await this.path(key), { force: true });
  }
}

let current: Storage | null = null;
export function setStorage(s: Storage | null) {
  current = s;
}
export function getStorage(): Storage {
  if (current) return current;
  if (process.env.STORAGE_DRIVER === "local") {
    if (process.env.NODE_ENV === "production") throw new Error("STORAGE_DRIVER=local is for development only");
    current = new LocalDiskStorage();
    return current;
  }
  const bucket = process.env.S3_BUCKET;
  if (!bucket) throw new Error("S3_BUCKET is not set");
  current = new S3Storage(bucket);
  return current;
}
