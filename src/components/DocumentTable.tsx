"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtBytes, fmtDate, humanize } from "@/lib/format";
import type { Doc } from "@/lib/types";
import { useFamily } from "./AppShell";
import { KINDS, UploadDialog } from "./UploadDialog";

/** File manager over every original upload, filterable by person, type, date and name. */
export function DocumentTable({ memberId, memberCanEdit }: { memberId?: string; memberCanEdit?: boolean }) {
  const { familyId, members } = useFamily();
  // Upload is offered when there is someone the user may add files for.
  const canEdit = memberId ? !!memberCanEdit : members.some((m) => m.canEdit);
  const [who, setWho] = useState(memberId ?? "");
  const [kind, setKind] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [q, setQ] = useState("");
  const [uploading, setUploading] = useState(false);
  const params = new URLSearchParams(Object.entries({ memberId: who, kind, from, to, q }).filter(([, v]) => v));
  const { data, mutate } = useSWR<Doc[]>(`/api/families/${familyId}/documents?${params}`, fetcher);
  const nameOf = (id: string) => members.find((m) => m.id === id)?.name ?? "";

  return (
    <div className="space-y-3">
      <div className="card grid grid-cols-2 gap-2 sm:grid-cols-6">
        {!memberId && (
          <select className="input" value={who} onChange={(e) => setWho(e.target.value)} aria-label="Person">
            <option value="">Everyone</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>
        )}
        <select className="input" value={kind} onChange={(e) => setKind(e.target.value)} aria-label="Type">
          <option value="">All types</option>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {humanize(k)}
            </option>
          ))}
        </select>
        <input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
        <input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name" aria-label="Search" />
        {canEdit && (
          <button className="btn-primary" onClick={() => setUploading(true)}>
            Upload
          </button>
        )}
      </div>
      {!data ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-gray-500">No files match.</p>
      ) : (
        <div className="card overflow-x-auto p-0">
          <table className="w-full text-left text-sm">
            <thead className="border-b bg-gray-50 text-xs text-gray-500">
              <tr>
                <th className="px-3 py-2">Date</th>
                <th className="px-3 py-2">File</th>
                {!memberId && <th className="px-3 py-2">Person</th>}
                <th className="px-3 py-2">Type</th>
                <th className="px-3 py-2">Size</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {data.map((d) => (
                <tr key={d.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-3 py-2">{fmtDate(d.documentDate)}</td>
                  <td className="max-w-56 truncate px-3 py-2" title={d.originalFilename}>
                    {d.title ?? d.originalFilename}
                  </td>
                  {!memberId && <td className="px-3 py-2">{nameOf(d.memberId)}</td>}
                  <td className="px-3 py-2">{humanize(d.kind)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-gray-500">{fmtBytes(d.sizeBytes)}</td>
                  <td className="whitespace-nowrap px-3 py-2 text-right">
                    <a className="mr-3 text-blue-700" href={`/api/documents/${d.id}/url`} target="_blank" rel="noopener">
                      Open
                    </a>
                    <a className="text-blue-700" href={`/api/documents/${d.id}/url?download=1`}>
                      Download
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {uploading && <UploadDialog memberId={memberId} onClose={() => setUploading(false)} onSaved={() => mutate()} />}
    </div>
  );
}
