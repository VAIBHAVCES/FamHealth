"use client";

import Link from "next/link";
import { useFamily } from "./AppShell";
import { MemberSummaryCard } from "./MemberSummaryCard";

export function FamilyHome() {
  const { members, familyName, isOwner } = useFamily();
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">{familyName}</h1>
      {members.length === 0 ? (
        <div className="card text-sm text-gray-600">
          No family members yet.{" "}
          {isOwner && (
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
