"use client";

import { useState } from "react";

const COLORS = ["bg-blue-600", "bg-emerald-600", "bg-amber-600", "bg-rose-600", "bg-violet-600", "bg-cyan-700", "bg-fuchsia-600", "bg-lime-700"];

function initials(name: string | null, email: string) {
  const src = (name?.trim() || email.split("@")[0]).replace(/[^\p{L}\p{N} ]+/gu, " ").trim();
  const parts = src.split(/\s+/).filter(Boolean);
  const s = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? "?").slice(0, 2);
  return s.toUpperCase();
}

function colorFor(seed: string) {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return COLORS[h % COLORS.length];
}

/** A user's photo, or their initials on a colored circle when there is none or it fails to load. */
export function Avatar({ user, size = 32 }: { user: { email: string; name: string | null; avatarUrl: string | null }; size?: number }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const style = { width: size, height: size, fontSize: Math.round(size * 0.4) };
  if (user.avatarUrl && failedUrl !== user.avatarUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- signed, per-user URLs; next/image adds nothing here
      <img
        src={user.avatarUrl}
        alt=""
        style={style}
        className="shrink-0 rounded-full bg-gray-100 object-cover"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(user.avatarUrl)}
      />
    );
  }
  return (
    <span style={style} className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold text-white ${colorFor(user.email)}`} aria-hidden="true">
      {initials(user.name, user.email)}
    </span>
  );
}
