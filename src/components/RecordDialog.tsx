"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";
import { localDateTimeValue, localDay } from "@/lib/format";
import type { HealthEvent } from "@/lib/types";
import { Modal } from "./Modal";
import { SchemaForm } from "./SchemaForm";
import { ACCEPT, uploadFile } from "./upload";
import { useEventTypes } from "./useEventTypes";

const KIND_FOR_TYPE: Record<string, string> = { doctor_visit: "prescription", bill: "bill", lab_test: "lab_report" };

/** Add or edit any record type. Date and time default to now; back-dating is one tap away. */
export function RecordDialog({
  memberId,
  typeKey: initialType,
  existing,
  defaultDay,
  onClose,
  onSaved,
}: {
  memberId: string;
  typeKey?: string;
  existing?: HealthEvent;
  defaultDay?: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { types, byKey } = useEventTypes();
  const [typeKey, setTypeKey] = useState(existing?.typeKey ?? initialType ?? "");
  const [when, setWhen] = useState(() => {
    if (existing) return localDateTimeValue(new Date(existing.occurredAt));
    const now = new Date();
    if (defaultDay && defaultDay !== localDay(now)) return `${defaultDay}T09:00`;
    return localDateTimeValue(now);
  });
  const [data, setData] = useState<Record<string, unknown>>(existing?.data ?? {});
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [keepDocs, setKeepDocs] = useState(existing?.documents ?? []);
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const t = byKey.get(typeKey);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!t) return;
    setErr(null);
    try {
      const occurredAt = new Date(when);
      const ids: string[] = keepDocs.map((d) => d.id);
      for (const [i, f] of files.entries()) {
        setStatus(`Uploading ${i + 1} of ${files.length}…`);
        ids.push(await uploadFile(f, { memberId, kind: KIND_FOR_TYPE[typeKey] ?? "other", documentDate: localDay(occurredAt) }));
      }
      setStatus("Saving…");
      const body = { occurredAt: occurredAt.toISOString(), data, notes: notes || undefined, documentIds: ids };
      if (existing) await api(`/api/events/${existing.id}`, { method: "PATCH", body });
      else await api(`/api/members/${memberId}/events`, { body: { ...body, typeKey } });
      onSaved();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setStatus(null);
    }
  };

  return (
    <Modal title={existing ? `Edit ${t?.label.toLowerCase() ?? "record"}` : t ? `Add ${t.label.toLowerCase()}` : "Add a record"} onClose={onClose}>
      {!typeKey ? (
        <div className="grid grid-cols-2 gap-2">
          {types.map((x) => (
            <button key={x.key} className="btn-secondary min-h-14 justify-start" onClick={() => setTypeKey(x.key)}>
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: x.ui.color }} />
              {x.label}
            </button>
          ))}
        </div>
      ) : !t ? (
        <p>Loading…</p>
      ) : (
        <form onSubmit={save} className="space-y-4">
          <div>
            <label className="label" htmlFor="rd-when">Date and time</label>
            <input id="rd-when" className="input" type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required />
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-sm">
              <button type="button" className="link" onClick={() => setWhen(localDateTimeValue(new Date()))}>
                Set to now
              </button>
              <span className="text-muted">Change this to record an older report.</span>
            </div>
          </div>
          <SchemaForm schema={t.schema} fields={t.ui.fields} value={data} onChange={setData} />
          <div>
            <label className="label" htmlFor="rd-notes">Notes</label>
            <textarea id="rd-notes" className="input min-h-20" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor="rd-files">Attach scans or PDFs</label>
            {keepDocs.map((d) => (
              <div key={d.id} className="mb-2 flex items-center justify-between gap-3 rounded-xl border border-line bg-subtle px-3 py-1.5 text-sm">
                <span className="truncate">{d.title ?? d.originalFilename}</span>
                <button type="button" className="link-danger" onClick={() => setKeepDocs(keepDocs.filter((x) => x.id !== d.id))}>
                  Detach
                </button>
              </div>
            ))}
            <input id="rd-files" type="file" multiple accept={ACCEPT} className="block w-full text-sm text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-xl file:border file:border-line-strong file:bg-surface file:px-4 file:text-sm file:font-medium file:text-ink hover:file:bg-subtle" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
            <p className="mt-1.5 text-xs text-muted">Originals are stored exactly as uploaded.</p>
          </div>
          {err && <p className="notice-error">{err}</p>}
          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button className="btn-primary" disabled={!!status}>
              {status ?? (existing ? "Save changes" : "Save record")}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
