"use client";

import type { DocSummary } from "@/lib/types";
import { humanize } from "@/lib/format";

export function DocLinks({ docs }: { docs: DocSummary[] }) {
  return (
    <ul className="space-y-1">
      {docs.map((d) => (
        <li key={d.id} className="flex items-center justify-between gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm">
          <span className="min-w-0 truncate">
            {d.title ?? d.originalFilename} <span className="text-xs text-gray-500">· {humanize(d.kind)}</span>
          </span>
          <span className="flex shrink-0 gap-3">
            <a className="text-blue-700" href={`/api/documents/${d.id}/url`} target="_blank" rel="noopener">
              Open
            </a>
            <a className="text-blue-700" href={`/api/documents/${d.id}/url?download=1`}>
              Download
            </a>
          </span>
        </li>
      ))}
    </ul>
  );
}
