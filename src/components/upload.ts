"use client";

import { api } from "@/lib/api";

export const ACCEPT = "application/pdf,image/jpeg,image/png,image/webp,image/heic,image/heif";

async function sha256Hex(file: File) {
  const buf = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function guessMime(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext === "heic" ? "image/heic" : ext === "pdf" ? "application/pdf" : "application/octet-stream";
}

/**
 * Uploads one original file unchanged: hash in the browser, register with the backend,
 * PUT the bytes to a short-lived signed URL, then ask the backend to verify the hash.
 */
export async function uploadFile(file: File, opts: { memberId: string; kind: string; documentDate: string; title?: string }) {
  const mime = guessMime(file);
  const sha256 = await sha256Hex(file);
  const { document, uploadUrl } = await api<{ document: { id: string }; uploadUrl: string | null }>("/api/documents", {
    body: { memberId: opts.memberId, filename: file.name, mime, sizeBytes: file.size, sha256, kind: opts.kind, documentDate: opts.documentDate, title: opts.title },
  });
  if (uploadUrl) {
    const put = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "content-type": mime } });
    if (!put.ok) throw new Error(`Upload failed (${put.status}). Please try again.`);
    await api(`/api/documents/${document.id}/complete`, { method: "POST", body: {} });
  }
  return document.id;
}
