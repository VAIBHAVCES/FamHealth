"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { ApiError, fetcher } from "@/lib/api";
import type { Member } from "@/lib/types";
import { useOptionalFamily } from "./AppShell";
import { Calendar } from "./Calendar";
import { DocumentTable } from "./DocumentTable";
import { EventList } from "./EventList";
import { MemberSummaryCard } from "./MemberSummaryCard";
import { RecordDialog } from "./RecordDialog";
import { SugarChart } from "./SugarChart";

const TABS = [
  { key: "summary", label: "Summary" },
  { key: "calendar", label: "Calendar" },
  { key: "sugar", label: "Sugar" },
  { key: "visits", label: "Doctor visits" },
  { key: "bills", label: "Bills" },
  { key: "files", label: "Files" },
] as const;

export function MemberView({ memberId }: { memberId: string }) {
  const family = useOptionalFamily();
  // Loaded directly, so a person shared from another family opens from any of your families.
  const { data: member, error } = useSWR<Member>(`/api/members/${memberId}`, fetcher);
  const canEdit = !!member?.canEdit;
  const back = family ? `/families/${family.familyId}` : "/";
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("summary");
  const [adding, setAdding] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  if (error)
    return (
      <div className="card">
        {error instanceof ApiError && error.status === 404 ? "Member not found." : "Could not load this member."}{" "}
        <Link href={back} className="text-blue-700">
          Back
        </Link>
      </div>
    );
  if (!member) return <p className="text-gray-500">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href={back} className="text-sm text-gray-500">
          ← {family ? family.familyName : "Dashboard"}
        </Link>
        <h1 className="w-full text-xl font-semibold sm:w-auto">{member.name}</h1>
        {!canEdit && <span className="text-xs text-gray-500">View only</span>}
        {canEdit && (
          <div className="flex w-full flex-wrap gap-2 sm:ml-auto sm:w-auto">
            <button className="btn-primary" onClick={() => setAdding("sugar_reading")}>
              Log sugar
            </button>
            <button className="btn-secondary" onClick={() => setAdding("doctor_visit")}>
              Doctor visit
            </button>
            <button className="btn-secondary" onClick={() => setAdding("bill")}>
              Bill
            </button>
            <button className="btn-secondary" onClick={() => setAdding("")}>
              Other
            </button>
          </div>
        )}
      </div>

      <div className="-mx-3 flex gap-1 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        {TABS.map((t) => (
          <button key={t.key} onClick={() => setTab(t.key)} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm ${tab === t.key ? "bg-blue-600 text-white" : "bg-white text-gray-700 ring-1 ring-gray-200"}`}>
            {t.label}
          </button>
        ))}
      </div>

      <div key={refresh}>
        {tab === "summary" && (
          <div className="space-y-4">
            <MemberSummaryCard member={member} detailed refreshKey={refresh} />
            <SugarChart member={member} />
          </div>
        )}
        {tab === "calendar" && <Calendar memberId={member.id} canEdit={canEdit} />}
        {tab === "sugar" && (
          <div className="space-y-4">
            <SugarChart member={member} />
            <EventList memberId={member.id} type="sugar_reading" limit={100} refreshKey={refresh} canEdit={canEdit} />
          </div>
        )}
        {tab === "visits" && <EventList memberId={member.id} type="doctor_visit" refreshKey={refresh} canEdit={canEdit} />}
        {tab === "bills" && <EventList memberId={member.id} type="bill" limit={200} refreshKey={refresh} canEdit={canEdit} />}
        {tab === "files" && <DocumentTable memberId={member.id} memberCanEdit={canEdit} />}
      </div>

      {adding !== null && <RecordDialog memberId={member.id} typeKey={adding || undefined} onClose={() => setAdding(null)} onSaved={() => setRefresh((r) => r + 1)} />}
    </div>
  );
}
