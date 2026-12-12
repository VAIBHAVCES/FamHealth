"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtBytes, fmtDate, humanize } from "@/lib/format";
import type { Doc } from "@/lib/types";
import { FileText, Search, Upload } from "lucide-react";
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

  const hasFilters = !!(kind || from || to || q || (!memberId && who));

  return (
    <div className="space-y-4">
      <div className="card grid grid-cols-2 gap-3 p-4 sm:p-4 lg:grid-cols-[repeat(5,minmax(0,1fr))_auto] lg:items-end">
        <div className="col-span-2 lg:col-span-1">
          <label className="label" htmlFor="dt-q">
            Search
          </label>
          <div className="relative">
            <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input id="dt-q" className="input pl-10" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="File name" />
          </div>
        </div>
        {!memberId && (
          <div>
            <label className="label" htmlFor="dt-who">
              Person
            </label>
            <select id="dt-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>
              <option value="">Everyone</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div>
          <label className="label" htmlFor="dt-kind">
            Type
          </label>
          <select id="dt-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="">All types</option>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {humanize(k)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="dt-from">
            From
          </label>
          <input id="dt-from" className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div>
          <label className="label" htmlFor="dt-to">
            To
          </label>
          <input id="dt-to" className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} />
        </div>
        {canEdit && (
          <button className="btn-primary col-span-2 lg:col-span-1" onClick={() => setUploading(true)}>
            <Upload size={16} aria-hidden />
            Upload files
          </button>
        )}
      </div>
      {!data ? (
        <div className="card h-40 animate-pulse" aria-busy="true" aria-label="Loading" />
      ) : data.length === 0 ? (
        <div className="card flex flex-col items-start gap-3">
          <FileText size={24} className="text-muted" aria-hidden />
          <p className="text-ink-2">{hasFilters ? "No files match these filters." : "No files yet. Upload prescriptions, reports and bills to keep the originals safe."}</p>
          {hasFilters ? (
            <button
              className="btn-secondary"
              onClick={() => {
                setKind("");
                setFrom("");
                setTo("");
                setQ("");
                if (!memberId) setWho("");
              }}
            >
              Clear filters
            </button>
          ) : (
            canEdit && (
              <button className="btn-primary" onClick={() => setUploading(true)}>
                <Upload size={16} aria-hidden />
                Upload files
              </button>
            )
          )}
        </div>
      ) : (
        <>
          <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-soft sm:hidden">
            {data.map((d) => (
              <li key={d.id} className="px-4 py-3">
                <p className="truncate font-medium" title={d.originalFilename}>
                  {d.title ?? d.originalFilename}
                </p>
                <p className="num text-sm text-muted">
                  {[fmtDate(d.documentDate), !memberId && nameOf(d.memberId), humanize(d.kind), fmtBytes(d.sizeBytes)].filter(Boolean).join(" · ")}
                </p>
                <div className="mt-1 flex gap-4 text-sm">
                  <a className="link" href={`/api/documents/${d.id}/url`} target="_blank" rel="noopener">
                    Open
                  </a>
                  <a className="link" href={`/api/documents/${d.id}/url?download=1`}>
                    Download
                  </a>
                </div>
              </li>
            ))}
          </ul>
          <div className="overflow-x-auto rounded-2xl border border-line bg-surface shadow-soft max-sm:hidden">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Date</th>
                  <th className="px-4 py-3 font-medium">File</th>
                  {!memberId && <th className="px-4 py-3 font-medium">Person</th>}
                  <th className="px-4 py-3 font-medium">Type</th>
                  <th className="px-4 py-3 text-right font-medium">Size</th>
                  <th className="px-4 py-3">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {data.map((d) => (
                  <tr key={d.id} className=" hover:bg-subtle">
                    <td className="num whitespace-nowrap px-4 py-3">{fmtDate(d.documentDate)}</td>
                    <td className="max-w-64 truncate px-4 py-3 font-medium" title={d.originalFilename}>
                      {d.title ?? d.originalFilename}
                    </td>
                    {!memberId && <td className="px-4 py-3">{nameOf(d.memberId)}</td>}
                    <td className="px-4 py-3">{humanize(d.kind)}</td>
                    <td className="num whitespace-nowrap px-4 py-3 text-right text-muted">{fmtBytes(d.sizeBytes)}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <a className="link mr-4" href={`/api/documents/${d.id}/url`} target="_blank" rel="noopener">
                        Open
                      </a>
                      <a className="link" href={`/api/documents/${d.id}/url?download=1`}>
                        Download
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {uploading && <UploadDialog memberId={memberId} onClose={() => setUploading(false)} onSaved={() => mutate()} />}
    </div>
  );
}
