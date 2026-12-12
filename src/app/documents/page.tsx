import { AppShell } from "@/components/AppShell";
import { DocumentTable } from "@/components/DocumentTable";

export default function DocumentsPage() {
  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-3xl">Files</h1>
        <p className="mt-1 text-muted">Every original scan and PDF, for everyone in the family.</p>
      </div>
      <DocumentTable />
    </AppShell>
  );
}
