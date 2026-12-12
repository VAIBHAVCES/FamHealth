"use client";

import { UserPlus } from "lucide-react";
import Link from "next/link";
import { useFamily } from "./AppShell";
import { BackLink } from "./BackLink";
import { MemberSummaryCard } from "./MemberSummaryCard";

/** Summary page for one family: a card per person, including people shared from other families. */
export function FamilyHome() {
  const { members, familyName, canEdit } = useFamily();
  return (
    <div className="space-y-6">
      <div>
        <BackLink href="/">Dashboard</BackLink>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl">{familyName}</h1>
            <p className="mt-1 text-muted">
              {members.length === 1 ? "1 person" : `${members.length} people`} tracked
            </p>
          </div>
          {canEdit && members.length > 0 && (
            <Link href="/settings" className="btn-secondary">
              <UserPlus size={16} aria-hidden />
              Add member
            </Link>
          )}
        </div>
      </div>
      {members.length === 0 ? (
        <div className="card flex flex-col items-start gap-3">
          <h2 className="text-lg">No family members yet</h2>
          <p className="text-muted">Add the people whose health you want to track. They do not need to sign in.</p>
          {canEdit && (
            <Link href="/settings" className="btn-primary">
              <UserPlus size={16} aria-hidden />
              Add a member
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {members.map((m) => (
            <MemberSummaryCard key={m.id} member={m} />
          ))}
        </div>
      )}
    </div>
  );
}
