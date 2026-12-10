"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtTime, localDay } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { useFamily } from "./AppShell";
import { DocLinks } from "./DocLinks";
import { EventDetail } from "./EventDetail";
import { RecordDialog } from "./RecordDialog";
import { useEventTypes } from "./useEventTypes";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Calendar({ memberId }: { memberId: string }) {
  const { canEdit } = useFamily();
  const { byKey } = useEventTypes();
  const [month, setMonth] = useState(() => {
    const d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });
  const [selected, setSelected] = useState(() => localDay(new Date()));
  const [open, setOpen] = useState<HealthEvent | null>(null);
  const [adding, setAdding] = useState(false);

  const next = new Date(month.getFullYear(), month.getMonth() + 1, 1);
  const key = `/api/members/${memberId}/events?from=${month.toISOString()}&to=${next.toISOString()}`;
  const { data: events, mutate } = useSWR<HealthEvent[]>(key, fetcher);

  const byDay = useMemo(() => {
    const m = new Map<string, HealthEvent[]>();
    for (const e of events ?? []) {
      const d = localDay(new Date(e.occurredAt));
      m.set(d, [...(m.get(d) ?? []), e]);
    }
    return m;
  }, [events]);

  const cells = useMemo(() => {
    const lead = (month.getDay() + 6) % 7; // Monday first
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate();
    return [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
  }, [month]);

  const today = localDay(new Date());
  const dayEvents = byDay.get(selected) ?? [];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_320px]">
      <div className="card p-2 sm:p-4">
        <div className="mb-2 flex items-center justify-between">
          <button className="btn-secondary px-3" onClick={() => shift(-1)} aria-label="Previous month">
            ‹
          </button>
          <div className="text-center">
            <div className="font-semibold">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</div>
            <button
              className="text-xs text-blue-700"
              onClick={() => {
                const d = new Date();
                setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
                setSelected(localDay(d));
              }}
            >
              Today
            </button>
          </div>
          <button className="btn-secondary px-3" onClick={() => shift(1)} aria-label="Next month">
            ›
          </button>
        </div>
        <div className="grid grid-cols-7 text-center text-xs text-gray-500">
          {WEEKDAYS.map((w) => (
            <div key={w} className="py-1">
              {w}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-lg bg-gray-200">
          {cells.map((d, i) => {
            if (!d) return <div key={`b${i}`} className="min-h-14 bg-gray-50 sm:min-h-20" />;
            const k = localDay(d);
            const evs = byDay.get(k) ?? [];
            const sugars = evs.filter((e) => e.typeKey === "sugar_reading").map((e) => e.data.value as number);
            const others = evs.filter((e) => e.typeKey !== "sugar_reading");
            return (
              <button key={k} onClick={() => setSelected(k)} className={`min-h-14 bg-white p-1 text-left align-top sm:min-h-20 ${k === selected ? "ring-2 ring-inset ring-blue-500" : ""}`}>
                <div className={`text-xs ${k === today ? "inline-block rounded-full bg-blue-600 px-1.5 font-semibold text-white" : "text-gray-700"}`}>{d.getDate()}</div>
                {sugars.length > 0 && <div className="truncate text-[10px] font-medium text-red-600 sm:text-xs">{sugars.join(" · ")}</div>}
                <div className="mt-0.5 flex flex-wrap gap-0.5">
                  {others.slice(0, 4).map((e) => (
                    <span key={e.id} className="h-2 w-2 rounded-full" style={{ background: byKey.get(e.typeKey)?.ui.color ?? "#999" }} title={e.title ?? ""} />
                  ))}
                </div>
              </button>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-3 text-xs text-gray-600">
          <span className="text-red-600">Numbers = sugar readings</span>
          {[...byKey.values()]
            .filter((t) => t.key !== "sugar_reading")
            .map((t) => (
              <span key={t.key} className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full" style={{ background: t.ui.color }} />
                {t.label}
              </span>
            ))}
        </div>
      </div>

      <div className="card">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">{fmtDate(selected)}</h3>
          {canEdit && (
            <button className="btn-primary px-3 py-1.5" onClick={() => setAdding(true)}>
              + Add
            </button>
          )}
        </div>
        {dayEvents.length === 0 ? (
          <p className="text-sm text-gray-500">Nothing recorded on this day.</p>
        ) : (
          <ul className="space-y-2">
            {dayEvents.map((e) => (
              <li key={e.id}>
                <button onClick={() => setOpen(e)} className="w-full rounded-lg border border-gray-200 p-2 text-left hover:bg-gray-50">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: byKey.get(e.typeKey)?.ui.color }} />
                    <span className="font-medium">{e.title}</span>
                    <span className="ml-auto text-xs text-gray-500">{fmtTime(e.occurredAt)}</span>
                  </div>
                  {e.typeKey === "doctor_visit" && Array.isArray(e.data.medicines) && (
                    <p className="mt-1 text-xs text-gray-600">{(e.data.medicines as { name: string }[]).map((m) => m.name).join(", ")}</p>
                  )}
                </button>
                {e.documents.length > 0 && (
                  <div className="mt-1">
                    <DocLinks docs={e.documents} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {open && <EventDetail event={open} onClose={() => setOpen(null)} onChanged={() => mutate()} />}
      {adding && <RecordDialog memberId={memberId} defaultDay={selected} onClose={() => setAdding(false)} onSaved={() => mutate()} />}
    </div>
  );
}
