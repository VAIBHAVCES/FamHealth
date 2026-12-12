"use client";

import type { DocSummary } from "@/lib/types";
import { humanize } from "@/lib/format";
import { FileText } from "lucide-react";

export function DocLinks({ docs }: { docs: DocSummary[] }) {
  return (
    <ul className="space-y-1">
      {docs.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-subtle px-3 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-2 truncate">
            <FileText size={16} className="shrink-0 text-muted" aria-hidden />
            <span className="truncate">{d.title ?? d.originalFilename}</span> <span className="shrink-0 text-muted">{humanize(d.kind)}</span>
          </span>
          <span className="flex shrink-0 gap-3">
            <a className="link" href={`/api/documents/${d.id}/url`} target="_blank" rel="noopener">
              Open
            </a>
            <a className="link" href={`/api/documents/${d.id}/url?download=1`}>
              Download
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}
