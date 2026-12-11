"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtMoney, humanize } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { Paperclip } from "lucide-react";
import { EventDetail } from "./EventDetail";

type Med = { name: string; strength?: string; dose?: string; timing?: string; durationDays?: number; purpose?: string };

/** Newest records of one type. Visits show the medicines prescribed that day. */
export function EventList({ memberId, type, limit = 50, refreshKey, canEdit }: { memberId: string; type: string; limit?: number; refreshKey?: number; canEdit: boolean }) {
  const { data, mutate } = useSWR<HealthEvent[]>(`/api/members/${memberId}/events?type=${type}&latest=${limit}&r=${refreshKey ?? 0}`, fetcher);
  const [open, setOpen] = useState<HealthEvent | null>(null);
  if (!data)
    return (
      <div className="space-y-2" aria-busy="true" aria-label="Loading">
        {[0, 1, 2].map((i) => (
          <div key={i} className="card h-20 animate-pulse" />
        ))}
      </div>
    );
  if (!data.length) return <p className="card text-muted">Nothing recorded yet. Use the buttons above to add the first one.</p>;
  const billTotal = type === "bill" ? data.reduce((s, e) => s + (Number(e.data.amount) || 0), 0) : 0;
  return (
    <div className="space-y-3">
      {type === "bill" && (
        <div className="flex items-baseline justify-between gap-3 rounded-2xl border border-line bg-subtle px-4 py-3 sm:px-6">
          <span className="text-sm text-muted">Total of the {data.length} bills shown</span>
          <span className="num font-display text-2xl font-semibold">{fmtMoney(billTotal)}</span>
        </div>
      )}
      <ul className="divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface shadow-soft">
        {data.map((e) => (
          <li key={e.id}>
            <button onClick={() => setOpen(e)} className="block w-full px-4 py-3.5 text-left hover:bg-subtle sm:px-6">
              <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
                {type === "sugar_reading" ? (
                  <span className="num font-display text-xl font-semibold text-sugar">{String(e.data.value)}</span>
                ) : null}
                <span className="font-medium">{type === "sugar_reading" ? humanize(String(e.data.context ?? "")) : e.title}</span>
                <span className="num text-sm text-muted">{fmtDateTime(e.occurredAt)}</span>
                {e.documents.length > 0 && (
                  <span className="ml-auto flex items-center gap-1 text-sm text-muted">
                    <Paperclip size={14} aria-hidden />
                    {e.documents.length} {e.documents.length === 1 ? "file" : "files"}
                  </span>
                )}
              </div>
              {type === "doctor_visit" && (
                <>
                  <p className="text-sm text-muted">{[e.data.specialty, e.data.hospital].filter(Boolean).join(" · ")}</p>
                  {e.data.diagnosis ? <p className="mt-1 text-sm text-ink-2">Diagnosis: {String(e.data.diagnosis)}</p> : null}
                  {Array.isArray(e.data.medicines) && e.data.medicines.length > 0 && (
                    <ul className="mt-3 space-y-1.5 border-l-2 border-accent/30 pl-3 text-sm">
                      {(e.data.medicines as Med[]).map((m, i) => (
                        <li key={i} className="flex flex-wrap gap-x-2">
                          <span className="font-medium text-ink">{m.name}</span>
                          {m.strength && <span className="text-ink-2">{m.strength}</span>}
                          {m.dose && <span className="num text-muted">{m.dose}</span>}
                          {m.timing && <span className="text-muted">{humanize(m.timing)}</span>}
                          {m.durationDays ? <span className="text-muted">{m.durationDays} days</span> : null}
                          {m.purpose && <span className="text-accent-ink">For {m.purpose}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
                  {e.data.followUpOn ? <p className="mt-2 text-sm text-muted">Next visit: {fmtDate(String(e.data.followUpOn))}</p> : null}
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
      {open && <EventDetail event={open} canEdit={canEdit} onClose={() => setOpen(null)} onChanged={() => mutate()} />}
    </div>
  );
}
