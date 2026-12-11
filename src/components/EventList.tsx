"use client";

import { useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtMoney, humanize } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { EventDetail } from "./EventDetail";

type Med = { name: string; strength?: string; dose?: string; timing?: string; durationDays?: number; purpose?: string };

/** Newest records of one type. Visits show the medicines prescribed that day. */
export function EventList({ memberId, type, limit = 50, refreshKey, canEdit }: { memberId: string; type: string; limit?: number; refreshKey?: number; canEdit: boolean }) {
  const { data, mutate } = useSWR<HealthEvent[]>(`/api/members/${memberId}/events?type=${type}&latest=${limit}&r=${refreshKey ?? 0}`, fetcher);
  const [open, setOpen] = useState<HealthEvent | null>(null);
  if (!data) return <p className="text-sm text-gray-500">Loading…</p>;
  if (!data.length) return <p className="text-sm text-gray-500">Nothing recorded yet.</p>;
  const billTotal = type === "bill" ? data.reduce((s, e) => s + (Number(e.data.amount) || 0), 0) : 0;
  return (
    <div className="space-y-2">
      {type === "bill" && <p className="text-sm text-gray-600">Total of the {data.length} bills shown: {fmtMoney(billTotal)}</p>}
      {data.map((e) => (
        <button key={e.id} onClick={() => setOpen(e)} className="card block w-full text-left hover:border-blue-300">
          <div className="flex flex-wrap items-baseline gap-x-3">
            <span className="font-medium">{e.title}</span>
            <span className="text-sm text-gray-500">{fmtDateTime(e.occurredAt)}</span>
            {e.documents.length > 0 && <span className="ml-auto text-xs text-blue-700">{e.documents.length} file(s)</span>}
          </div>
          {type === "doctor_visit" && (
            <>
              <p className="text-sm text-gray-600">{[e.data.specialty, e.data.hospital].filter(Boolean).join(" · ")}</p>
              {e.data.diagnosis ? <p className="text-sm">Diagnosis: {String(e.data.diagnosis)}</p> : null}
              {Array.isArray(e.data.medicines) && e.data.medicines.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-sm">
                  {(e.data.medicines as Med[]).map((m, i) => (
                    <li key={i}>
                      <b>{m.name}</b> {m.strength} {m.dose && <span className="text-gray-600">· {m.dose}</span>} {m.timing && <span className="text-gray-600">· {humanize(m.timing)}</span>}
                      {m.durationDays ? <span className="text-gray-600"> · {m.durationDays} days</span> : null}
                      {m.purpose && <span className="ml-1 rounded bg-blue-50 px-1.5 text-xs text-blue-800">{m.purpose}</span>}
                    </li>
                  ))}
                </ul>
              )}
              {e.data.followUpOn ? <p className="mt-1 text-sm text-gray-600">Next visit: {fmtDate(String(e.data.followUpOn))}</p> : null}
            </>
          )}
          {type === "sugar_reading" && <p className="text-sm text-gray-600">{humanize(String(e.data.context ?? ""))}</p>}
        </button>
      ))}
      {open && <EventDetail event={open} canEdit={canEdit} onClose={() => setOpen(null)} onChanged={() => mutate()} />}
    </div>
  );
}
