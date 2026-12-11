"use client";

import { useState } from "react";

// Muted tints that read in light and dark; initials use the tint's own deep shade.
const COLORS = [
  "bg-[#d8ece4] text-[#11554a] dark:bg-[#1f3d35] dark:text-[#9fe0c9]",
  "bg-[#e3e4f6] text-[#3a3f8f] dark:bg-[#2a2d4d] dark:text-[#b9bdf2]",
  "bg-[#f6e3d6] text-[#8a3f12] dark:bg-[#43291b] dark:text-[#f2bf98]",
  "bg-[#f4dde4] text-[#8f2648] dark:bg-[#47222f] dark:text-[#f2a9c0]",
  "bg-[#dfeaf3] text-[#1f5578] dark:bg-[#1d3444] dark:text-[#a3cbe8]",
  "bg-[#ece6d2] text-[#6b5512] dark:bg-[#3b3420] dark:text-[#e0cd8f]",
];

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
        className="shrink-0 rounded-full bg-subtle object-cover"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(user.avatarUrl)}
      />
    );
  }
  return (
    <span style={style} className={`inline-flex shrink-0 select-none items-center justify-center rounded-full font-semibold ${colorFor(user.email)}`} aria-hidden="true">
      {initials(user.name, user.email)}
    </span>
  );
}
