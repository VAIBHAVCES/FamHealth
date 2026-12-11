"use client";

import { useMemo, useState } from "react";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtTime, localDay } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { DocLinks } from "./DocLinks";
import { Tip } from "./Tip";
import { EventDetail } from "./EventDetail";
import { RecordDialog } from "./RecordDialog";
import { useEventTypes } from "./useEventTypes";

const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function Calendar({ memberId, canEdit }: { memberId: string; canEdit: boolean }) {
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
    const filled = [...Array(lead).fill(null), ...Array.from({ length: days }, (_, i) => new Date(month.getFullYear(), month.getMonth(), i + 1))];
    // Pad the last week so the grid has no gaps.
    return [...filled, ...Array((7 - (filled.length % 7)) % 7).fill(null)];
  }, [month]);

  const today = localDay(new Date());
  const dayEvents = byDay.get(selected) ?? [];
  const shift = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1));

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
      <div className="card p-3 sm:p-5">
        <div className="mb-3 flex items-center gap-2">
          <h3 className="mr-auto pl-1 text-lg">{month.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h3>
          <button
            className="btn-secondary min-h-9 px-3"
            onClick={() => {
              const d = new Date();
              setMonth(new Date(d.getFullYear(), d.getMonth(), 1));
              setSelected(localDay(d));
            }}
          >
            Today
          </button>
          <Tip label="Previous month">
            <button className="btn-icon" onClick={() => shift(-1)} aria-label="Previous month">
              <ChevronLeft size={20} aria-hidden />
            </button>
          </Tip>
          <Tip label="Next month">
            <button className="btn-icon" onClick={() => shift(1)} aria-label="Next month">
              <ChevronRight size={20} aria-hidden />
            </button>
          </Tip>
        </div>
        <div className="grid grid-cols-7 text-center text-xs font-medium text-muted">
          {WEEKDAYS.map((w) => (
            <div key={w} className="pb-2">
              <span className="sm:hidden">{w[0]}</span>
              <span className="max-sm:hidden">{w}</span>
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line">
          {cells.map((d, i) => {
            if (!d) return <div key={`b${i}`} className="min-h-16 bg-subtle sm:min-h-24" />;
            const k = localDay(d);
            const evs = byDay.get(k) ?? [];
            const sugars = evs.filter((e) => e.typeKey === "sugar_reading").map((e) => e.data.value as number);
            const others = evs.filter((e) => e.typeKey !== "sugar_reading");
            const isSel = k === selected;
            return (
              <button
                key={k}
                onClick={() => setSelected(k)}
                aria-pressed={isSel}
                aria-label={`${fmtDate(k)}${evs.length ? `, ${evs.length} records` : ""}`}
                className={`flex min-h-16 flex-col items-start gap-0.5 p-1 text-left sm:min-h-24 sm:p-1.5 ${isSel ? "bg-accent-soft" : "bg-surface hover:bg-subtle"}`}
              >
                <span
                  className={`num flex size-6 items-center justify-center rounded-full text-xs font-medium sm:size-7 sm:text-sm ${k === today ? "bg-accent text-on-accent" : isSel ? "text-accent-ink" : "text-ink-2"}`}
                >
                  {d.getDate()}
                </span>
                {sugars.length > 0 && (
                  <span className="num w-full truncate text-xs font-medium text-sugar">
                    <span className="sm:hidden">{sugars[sugars.length - 1]}</span>
                    <span className="max-sm:hidden">{sugars.join(" · ")}</span>
                  </span>
                )}
                {others.length > 0 && (
                  <span className="flex flex-wrap gap-0.5 pl-0.5">
                    {others.slice(0, 4).map((e) => (
                      <span key={e.id} className="size-1.5 rounded-full sm:size-2" style={{ background: byKey.get(e.typeKey)?.ui.color ?? "#999" }} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="font-medium text-sugar">Numbers are sugar readings</span>
          {[...byKey.values()]
            .filter((t) => t.key !== "sugar_reading")
            .map((t) => (
              <span key={t.key} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: t.ui.color }} />
                {t.label}
              </span>
            ))}
        </div>
      </div>

      <div className="card self-start">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-lg">{fmtDate(selected)}</h3>
          {canEdit && (
            <button className="btn-primary min-h-10 px-3" onClick={() => setAdding(true)}>
              <Plus size={16} aria-hidden />
              Add record
            </button>
          )}
        </div>
        {dayEvents.length === 0 ? (
          <p className="text-sm text-muted">Nothing recorded on this day.</p>
        ) : (
          <ul className="space-y-2">
            {dayEvents.map((e) => (
              <li key={e.id}>
                <button onClick={() => setOpen(e)} className="w-full rounded-xl border border-line px-3 py-2.5 text-left hover:border-line-strong hover:bg-subtle">
                  <div className="flex items-center gap-2 text-sm">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ background: byKey.get(e.typeKey)?.ui.color }} />
                    <span className="min-w-0 truncate font-medium">{e.title}</span>
                    <span className="num ml-auto shrink-0 text-xs text-muted">{fmtTime(e.occurredAt)}</span>
                  </div>
                  {e.typeKey === "doctor_visit" && Array.isArray(e.data.medicines) && (
                    <p className="mt-1 pl-4.5 text-sm text-muted">{(e.data.medicines as { name: string }[]).map((m) => m.name).join(", ")}</p>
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

      {open && <EventDetail event={open} canEdit={canEdit} onClose={() => setOpen(null)} onChanged={() => mutate()} />}
      {adding && <RecordDialog memberId={memberId} defaultDay={selected} onClose={() => setAdding(false)} onSaved={() => mutate()} />}
    </div>
  );
}
