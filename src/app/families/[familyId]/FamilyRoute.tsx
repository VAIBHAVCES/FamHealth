"use client";

import { useParams } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { FamilyHome } from "@/components/FamilyHome";

export function FamilyRoute() {
  const { familyId } = useParams<{ familyId: string }>();
  return (
    <AppShell familyId={familyId}>
      <FamilyHome />
    </AppShell>
  );
}
