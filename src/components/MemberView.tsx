"use client";

import Link from "next/link";
import { useState } from "react";
import { useFamily } from "./AppShell";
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
  const { members, canEdit } = useFamily();
  const member = members.find((m) => m.id === memberId);
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("summary");
  const [adding, setAdding] = useState<string | null>(null);
  const [refresh, setRefresh] = useState(0);

  if (!member)
    return (
      <div className="card">
        Member not found. <Link href="/" className="text-blue-700">Back to family</Link>
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/" className="text-sm text-gray-500">
          ← Family
        </Link>
        <h1 className="w-full text-xl font-semibold sm:w-auto">{member.name}</h1>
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
        {tab === "calendar" && <Calendar memberId={member.id} />}
        {tab === "sugar" && (
          <div className="space-y-4">
            <SugarChart member={member} />
            <EventList memberId={member.id} type="sugar_reading" limit={100} refreshKey={refresh} />
          </div>
        )}
        {tab === "visits" && <EventList memberId={member.id} type="doctor_visit" refreshKey={refresh} />}
        {tab === "bills" && <EventList memberId={member.id} type="bill" limit={200} refreshKey={refresh} />}
        {tab === "files" && <DocumentTable memberId={member.id} />}
      </div>

      {adding !== null && <RecordDialog memberId={member.id} typeKey={adding || undefined} onClose={() => setAdding(null)} onSaved={() => setRefresh((r) => r + 1)} />}
    </div>
  );
}
