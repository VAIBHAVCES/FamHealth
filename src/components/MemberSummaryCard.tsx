"use client";

import Link from "next/link";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDate, fmtDateTime, fmtMoney, humanize } from "@/lib/format";
import type { Member, Summary } from "@/lib/types";

type Med = { name: string; strength?: string; dose?: string; purpose?: string };

export function MemberSummaryCard({ member, detailed = false, refreshKey = 0 }: { member: Member; detailed?: boolean; refreshKey?: number }) {
  const { data: s } = useSWR<Summary>(`/api/members/${member.id}/summary?r=${refreshKey}`, fetcher);
  const meds = (s?.lastVisit?.data.medicines as Med[] | undefined) ?? [];
  const body = !s ? (
    <p className="text-sm text-gray-500">Loading…</p>
  ) : (
    <dl className="grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
      <Item label="Last hospital visit">
        {s.lastVisit ? (
          <>
            {fmtDate(s.lastVisit.occurredAt)} · {String(s.lastVisit.data.doctor ?? "")}
            {s.lastVisit.data.hospital ? `, ${s.lastVisit.data.hospital}` : ""}
          </>
        ) : (
          "None recorded"
        )}
      </Item>
      <Item label="Next visit">{s.nextFollowUp ? fmtDate(s.nextFollowUp.on) : "Not scheduled"}</Item>
      <Item label="Last sugar reading">
        {s.lastSugar ? (
          <>
            <b className="text-red-700">{s.lastSugar.value}</b> {s.lastSugar.unit} · {humanize(s.lastSugar.context ?? "")} · {fmtDateTime(s.lastSugar.observedAt)}
          </>
        ) : (
          "None recorded"
        )}
      </Item>
      <Item label="Spent this month">{fmtMoney(s.spendThisMonth)}</Item>
      {detailed && (
        <div className="sm:col-span-2">
          <dt className="text-gray-500">Medicines prescribed at the last visit</dt>
          <dd>
            {meds.length ? (
              <ul className="mt-1 space-y-0.5">
                {meds.map((m, i) => (
                  <li key={i}>
                    <b>{m.name}</b> {m.strength} {m.dose && <span className="text-gray-600">· {m.dose}</span>}
                    {m.purpose && <span className="ml-1 rounded bg-blue-50 px-1.5 text-xs text-blue-800">{m.purpose}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              "None recorded"
            )}
          </dd>
        </div>
      )}
    </dl>
  );
  if (detailed) return <div className="card">{body}</div>;
  return (
    <Link href={`/members/${member.id}`} className="card block hover:border-blue-300">
      <div className="mb-2 flex items-baseline justify-between">
        <h2 className="text-lg font-semibold">
          {member.name}
          {member.sharedFrom && <span className="ml-2 align-middle text-xs font-normal text-gray-500">from {member.sharedFrom}</span>}
        </h2>
        <span className="text-xs text-gray-500">{s ? `${s.documentCount} files` : ""}</span>
      </div>
      {body}
    </Link>
  );
}

function Item({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="text-gray-500">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}
