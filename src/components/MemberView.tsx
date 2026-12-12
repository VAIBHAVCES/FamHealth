"use client";

import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { ApiError, fetcher } from "@/lib/api";
import type { Member } from "@/lib/types";
import { Droplet, Plus, Receipt, Stethoscope } from "lucide-react";
import { useOptionalFamily } from "./AppShell";
import { Avatar } from "./Avatar";
import { BackLink } from "./BackLink";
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
      <div className="card space-y-3">
        <p>{error instanceof ApiError && error.status === 404 ? "This member was not found." : "This member could not be loaded. Check your connection and refresh."}</p>
        <Link href={back} className="btn-secondary">
          Go back
        </Link>
      </div>
    );
  if (!member)
    return (
      <div className="space-y-4" aria-busy="true" aria-label="Loading">
        <div className="h-10 w-48 animate-pulse rounded-lg bg-surface" />
        <div className="card h-64 animate-pulse" />
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        <BackLink href={back}>{family ? family.familyName : "Dashboard"}</BackLink>
        <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-4">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar user={{ email: member.id, name: member.name, avatarUrl: null }} size={52} />
            <div className="min-w-0">
              <h1 className="truncate text-3xl">{member.name}</h1>
              <p className="text-sm text-muted">{member.sharedFrom ? `Shared from ${member.sharedFrom}` : canEdit ? "You can add and edit records" : "View only"}</p>
            </div>
          </div>
          {canEdit && (
            <div className="grid w-full grid-cols-2 gap-2 sm:ml-auto sm:flex sm:w-auto">
              <button className="btn-primary" onClick={() => setAdding("sugar_reading")}>
                <Droplet size={16} aria-hidden />
                Log sugar
              </button>
              <button className="btn-secondary" onClick={() => setAdding("doctor_visit")}>
                <Stethoscope size={16} aria-hidden />
                Add visit
              </button>
              <button className="btn-secondary" onClick={() => setAdding("bill")}>
                <Receipt size={16} aria-hidden />
                Add bill
              </button>
              <button className="btn-secondary" onClick={() => setAdding("")}>
                <Plus size={16} aria-hidden />
                Add other
              </button>
            </div>
          )}
        </div>
      </div>

      <div role="tablist" aria-label="Sections" className="-mx-4 flex gap-1 overflow-x-auto border-b border-line px-4 [scrollbar-width:none] sm:mx-0 sm:px-0">
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <button
              key={t.key}
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={`relative min-h-11 shrink-0 whitespace-nowrap rounded-t-lg px-3.5 text-sm font-medium ${on ? "text-accent" : "text-muted hover:text-ink"}`}
            >
              {t.label}
              <span className={`absolute inset-x-2 -bottom-px h-0.5 rounded-full ${on ? "bg-accent" : "bg-transparent"}`} aria-hidden />
            </button>
          );
        })}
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
