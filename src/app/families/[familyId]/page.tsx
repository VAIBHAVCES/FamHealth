import { Suspense } from "react";
import { FamilyRoute } from "./FamilyRoute";

export default function FamilyPage() {
  return (
    <Suspense fallback={<p className="p-6 text-gray-500">Loading…</p>}>
      <FamilyRoute />
    </Suspense>
  );
}
