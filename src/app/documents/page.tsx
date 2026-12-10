import { AppShell } from "@/components/AppShell";
import { DocumentTable } from "@/components/DocumentTable";

export default function DocumentsPage() {
  return (
    <AppShell>
      <h1 className="mb-3 text-xl font-semibold">Files</h1>
      <DocumentTable />
    </AppShell>
  );
}
