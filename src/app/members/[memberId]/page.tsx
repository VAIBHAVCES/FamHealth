import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { MemberRoute } from "./MemberRoute";

export default function MemberPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-gray-500">Loading…</p>}>
        <MemberRoute />
      </Suspense>
    </AppShell>
  );
}
