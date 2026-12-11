import { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { MemberRoute } from "./MemberRoute";

export default function MemberPage() {
  return (
    <AppShell>
      <Suspense fallback={<p className="text-muted">Loading…</p>}>
        <MemberRoute />
      </Suspense>
    </AppShell>
  );
}
