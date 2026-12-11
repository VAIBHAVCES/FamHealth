"use client";

import { useRef, useState } from "react";
import { useSWRConfig } from "swr";
import { api, errorText } from "@/lib/api";
import type { Me } from "@/lib/types";
import { useMe } from "./AppShell";
import { Avatar } from "./Avatar";

const SIZE = 256;

/** Crops the centre square of a photo and shrinks it to 256×256 WebP (JPEG if WebP is unsupported). */
async function toSquareImage(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("That file could not be read as a picture. Try a JPEG or PNG.");
  });
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const g = canvas.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  const blob = (type: string) => new Promise<Blob | null>((res) => canvas.toBlob(res, type, 0.85));
  const webp = await blob("image/webp");
  const out = webp?.type === "image/webp" ? webp : await blob("image/jpeg");
  if (!out) throw new Error("Could not prepare the picture");
  return out;
}

export function ProfileCard({ me }: { me: Me }) {
  const { mutate } = useSWRConfig();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const upload = async (file: File) => {
    setErr(null);
    setBusy(true);
    try {
      const img = await toSquareImage(file);
      const { key, uploadUrl } = await api<{ key: string; uploadUrl: string }>("/api/me/avatar", { body: { mime: img.type, sizeBytes: img.size } });
      const put = await fetch(uploadUrl, { method: "PUT", body: img, headers: { "content-type": img.type } });
      if (!put.ok) throw new Error(`Upload failed (${put.status}). Please try again.`);
      await api("/api/me/avatar/complete", { body: { key } });
      await mutate("/api/me");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };

  const remove = async () => {
    setErr(null);
    setBusy(true);
    try {
      await api("/api/me/avatar", { method: "DELETE" });
      await mutate("/api/me");
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card space-y-3">
      <h2 className="font-semibold">Your profile</h2>
      <div className="flex items-center gap-4">
        <Avatar user={me.user} size={72} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-medium">{me.user.name ?? me.user.email}</p>
          <p className="truncate text-sm text-gray-500">{me.user.email}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button className="btn-secondary" disabled={busy} onClick={() => input.current?.click()}>
              {busy ? "Saving…" : me.user.hasUploadedAvatar ? "Change picture" : "Upload picture"}
            </button>
            {me.user.hasUploadedAvatar && (
              <button className="btn-secondary" disabled={busy} onClick={remove}>
                Remove
              </button>
            )}
          </div>
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])}
          />
        </div>
      </div>
      {err && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}
    </section>
  );
}

/** The /profile page: works whether or not the user is in a family yet. */
export function ProfilePage() {
  const { me } = useMe();
  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Profile</h1>
      <ProfileCard me={me} />
    </div>
  );
}
