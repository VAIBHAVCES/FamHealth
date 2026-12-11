"use client";

import { ChevronRight, Paperclip } from "lucide-react";
import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtMoney, humanize } from "@/lib/format";
import type { Member, Summary } from "@/lib/types";
import { Avatar } from "./Avatar";

type Med = { name: string; strength?: string; dose?: string; purpose?: string };

/** Where a reading sits against the member's target band, if one is set. */
export function sugarStatus(value: number, member: Member) {
  const low = Number(member.attrs.sugarTargetLow) || null;
  const high = Number(member.attrs.sugarTargetHigh) || null;
  if (!low || !high) return { tone: "text-ink", note: null };
  if (value > high) return { tone: "text-sugar", note: `Above target (${low}–${high})` };
  if (value < low) return { tone: "text-warn", note: `Below target (${low}–${high})` };
  return { tone: "text-ok", note: `In target (${low}–${high})` };
}

export function MemberSummaryCard({ member, detailed = false, refreshKey = 0 }: { member: Member; detailed?: boolean; refreshKey?: number }) {
  const { data: s } = useSWR<Summary>(`/api/members/${member.id}/summary?r=${refreshKey}`, fetcher);
  const meds = (s?.lastVisit?.data.medicines as Med[] | undefined) ?? [];
  const status = s?.lastSugar ? sugarStatus(s.lastSugar.value, member) : null;

  const body = !s ? (
    <div className="space-y-3" aria-busy="true" aria-label="Loading summary">
      <div className="h-10 w-32 animate-pulse rounded-lg bg-subtle" />
      <div className="h-16 animate-pulse rounded-xl bg-subtle" />
    </div>
  ) : (
    <div className="space-y-4">
      <div>
        <p className="eyebrow">Last sugar reading</p>
        {s.lastSugar ? (
          <div className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <span className={`num font-display text-4xl font-semibold leading-none tracking-tight ${status?.tone}`}>{s.lastSugar.value}</span>
            <span className="text-sm text-muted">{s.lastSugar.unit}</span>
            <span className="w-full text-sm text-ink-2">
              {humanize(s.lastSugar.context ?? "")} · {fmtDateTime(s.lastSugar.observedAt)}
            </span>
            {status?.note && <span className={`w-full text-sm font-medium ${status.tone}`}>{status.note}</span>}
          </div>
        ) : (
          <p className="mt-1 text-ink-2">None recorded</p>
        )}
      </div>

      <dl className="grid overflow-hidden rounded-xl border border-line bg-subtle sm:grid-cols-3">
        <Stat label="Last hospital visit">
          {s.lastVisit ? (
            <>
              <span className="block">{fmtDate(s.lastVisit.occurredAt)}</span>
              <span className="block truncate text-muted">
                {String(s.lastVisit.data.doctor ?? "")}
                {s.lastVisit.data.hospital ? `, ${s.lastVisit.data.hospital}` : ""}
              </span>
            </>
          ) : (
            <span className="text-muted">None recorded</span>
          )}
        </Stat>
        <Stat label="Next visit">{s.nextFollowUp ? fmtDate(s.nextFollowUp.on) : <span className="text-muted">Not scheduled</span>}</Stat>
        <Stat label="Spent this month">
          <span className="num">{fmtMoney(s.spendThisMonth)}</span>
        </Stat>
      </dl>

      {detailed && (
        <div>
          <h3 className="mb-2 text-base">Medicines from the last visit</h3>
          {meds.length ? (
            <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
              {meds.map((m, i) => (
                <li key={i} className="flex flex-wrap items-baseline gap-x-2 px-4 py-3 text-sm">
                  <span className="font-medium text-ink">{m.name}</span>
                  {m.strength && <span className="text-ink-2">{m.strength}</span>}
                  {m.dose && <span className="num text-muted">{m.dose}</span>}
                  {m.purpose && <span className="ml-auto text-muted">For {m.purpose}</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">None recorded</p>
          )}
        </div>
      )}
    </div>
  );

  if (detailed) return <div className="card">{body}</div>;
  return (
    <Link href={`/members/${member.id}`} className="card-link group">
      <div className="mb-4 flex items-center gap-3">
        <Avatar user={{ email: member.id, name: member.name, avatarUrl: null }} size={44} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg">{member.name}</h2>
          {member.sharedFrom && <p className="truncate text-sm text-muted">Shared from {member.sharedFrom}</p>}
        </div>
        {s && s.documentCount > 0 && (
          <span className="num flex items-center gap-1 text-sm text-muted">
            <Paperclip size={14} aria-hidden />
            {s.documentCount} {s.documentCount === 1 ? "file" : "files"}
          </span>
        )}
        <ChevronRight size={20} className="text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
      </div>
      {body}
    </Link>
  );
}

function Stat({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0 border-line px-4 py-3 text-sm max-sm:flex max-sm:justify-between max-sm:gap-4 max-sm:[&:not(:last-child)]:border-b sm:[&:not(:last-child)]:border-r">
      <dt className="text-muted max-sm:shrink-0">{label}</dt>
      <dd className="mt-0.5 min-w-0 font-medium text-ink max-sm:text-right sm:mt-1">{children}</dd>
    </div>
  );
}
