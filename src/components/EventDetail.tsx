"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { useFamily } from "./AppShell";
import { DocLinks } from "./DocLinks";
import { Modal } from "./Modal";
import { RecordDialog } from "./RecordDialog";
import { SchemaView } from "./SchemaForm";
import { useEventTypes } from "./useEventTypes";

export function EventDetail({ event, onClose, onChanged }: { event: HealthEvent; onClose: () => void; onChanged: () => void }) {
  const { canEdit } = useFamily();
  const { byKey } = useEventTypes();
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const t = byKey.get(event.typeKey);

  if (editing) return <RecordDialog memberId={event.memberId} existing={event} onClose={() => setEditing(false)} onSaved={onChanged} />;

  const remove = async () => {
    if (!window.confirm("Delete this record? Attached files stay in the file library.")) return;
    try {
      await api(`/api/events/${event.id}`, { method: "DELETE" });
      onChanged();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <Modal title={event.title ?? t?.label ?? "Record"} onClose={onClose}>
      <p className="mb-3 text-sm text-gray-500">
        {t?.label} · {fmtDateTime(event.occurredAt)}
      </p>
      {t && <SchemaView schema={t.schema} fields={t.ui.fields} data={event.data} />}
      {event.notes && <p className="mt-3 whitespace-pre-wrap rounded bg-gray-50 p-2 text-sm">{event.notes}</p>}
      {event.documents.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 text-sm font-medium text-gray-700">Original files</h3>
          <DocLinks docs={event.documents} />
        </div>
      )}
      {err && <p className="mt-3 text-sm text-red-700">{err}</p>}
      {canEdit && (
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-danger" onClick={remove}>
            Delete
          </button>
          <button className="btn-primary" onClick={() => setEditing(true)}>
            Edit
          </button>
        </div>
      )}
    </Modal>
  );
}
