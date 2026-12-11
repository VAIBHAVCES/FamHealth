"use client";

import Link from "next/link";
import { useFamily } from "./AppShell";
import { MemberSummaryCard } from "./MemberSummaryCard";

/** Summary page for one family: a card per person, including people shared from other families. */
export function FamilyHome() {
  const { members, familyName, canEdit } = useFamily();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-2">
        <Link href="/" className="text-sm text-gray-500">
          ← Dashboard
        </Link>
        <h1 className="w-full text-xl font-semibold sm:w-auto">{familyName}</h1>
      </div>
      {members.length === 0 ? (
        <div className="card text-sm text-gray-600">
          No family members yet.{" "}
          {canEdit && (
            <Link href="/settings" className="text-blue-700">
              Add members in Settings
            </Link>
          )}
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {members.map((m) => (
            <MemberSummaryCard key={m.id} member={m} />
          ))}
        </div>
      )}
    </div>
  );
}
