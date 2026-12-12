"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";
import { fmtDateTime } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { DocLinks } from "./DocLinks";
import { Modal } from "./Modal";
import { RecordDialog } from "./RecordDialog";
import { SchemaView } from "./SchemaForm";
import { useEventTypes } from "./useEventTypes";

export function EventDetail({ event, canEdit, onClose, onChanged }: { event: HealthEvent; canEdit: boolean; onClose: () => void; onChanged: () => void }) {
  const { byKey } = useEventTypes();
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const t = byKey.get(event.typeKey);

  if (editing) return <RecordDialog memberId={event.memberId} existing={event} onClose={() => setEditing(false)} onSaved={onChanged} />;

  const remove = async () => {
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
      <p className="num mb-4 text-sm text-muted">
        {t?.label} · {fmtDateTime(event.occurredAt)}
      </p>
      {t && <SchemaView schema={t.schema} fields={t.ui.fields} data={event.data} />}
      {event.notes && <p className="mt-4 whitespace-pre-wrap rounded-xl border border-line bg-subtle p-3 text-sm">{event.notes}</p>}
      {event.documents.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-2 text-base">Original files</h3>
          <DocLinks docs={event.documents} />
        </div>
      )}
      {err && <p className="notice-error mt-3">{err}</p>}
      {canEdit && confirming && (
        <div role="alert" className="mt-6 rounded-2xl border border-danger/25 bg-danger-soft p-4">
          <p className="font-medium text-ink">Delete &ldquo;{event.title ?? t?.label ?? "this record"}&rdquo;?</p>
          <p className="mt-1 text-sm text-ink-2">Attached files stay in the file library.</p>
          <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button className="btn-secondary" onClick={() => setConfirming(false)} autoFocus>
              Cancel
            </button>
            <button className="btn bg-danger text-surface hover:opacity-90" onClick={remove}>
              Delete record
            </button>
          </div>
        </div>
      )}
      {canEdit && !confirming && (
        <div className="mt-6 flex justify-end gap-2 border-t border-line pt-4">
          <button className="btn-danger" onClick={() => setConfirming(true)}>
            Delete record
          </button>
          <button className="btn-primary" onClick={() => setEditing(true)}>
            Edit record
          </button>
        </div>
      )}
    </Modal>
  );
}
