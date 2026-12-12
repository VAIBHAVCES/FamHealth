"use client";

import { useState } from "react";
import { errorText } from "@/lib/api";
import { humanize, localDay } from "@/lib/format";
import { useFamily } from "./AppShell";
import { Modal } from "./Modal";
import { ACCEPT, uploadFile } from "./upload";

export const KINDS = ["prescription", "lab_report", "bill", "discharge_summary", "scan_or_xray", "other"];

/** Upload files on their own (no record), e.g. an old report to keep for reference. */
export function UploadDialog({ memberId, onClose, onSaved }: { memberId?: string; onClose: () => void; onSaved: () => void }) {
  const { members: all } = useFamily();
  const members = all.filter((m) => m.canEdit || m.id === memberId);
  const [who, setWho] = useState(memberId ?? members[0]?.id ?? "");
  const [kind, setKind] = useState("other");
  const [day, setDay] = useState(localDay(new Date()));
  const [title, setTitle] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    try {
      for (const [i, f] of files.entries()) {
        setStatus(`Uploading ${i + 1} of ${files.length}…`);
        await uploadFile(f, { memberId: who, kind, documentDate: day, title: title || undefined });
      }
      onSaved();
      onClose();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setStatus(null);
    }
  };

  return (
    <Modal title="Upload files" onClose={onClose}>
      <form onSubmit={save} className="space-y-4">
        {!memberId && (
          <div>
            <label className="label" htmlFor="up-who">For</label>
            <select id="up-who" className="input" value={who} onChange={(e) => setWho(e.target.value)}>
              {members.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="up-kind">Type</label>
            <select id="up-kind" className="input" value={kind} onChange={(e) => setKind(e.target.value)}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {humanize(k)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="up-day">Date on the document</label>
            <input id="up-day" className="input" type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="up-title">Title (optional)</label>
          <input id="up-title" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. KFT report, Apollo" />
        </div>
        <div>
          <label className="label" htmlFor="up-files">Files</label>
          <input id="up-files" type="file" multiple accept={ACCEPT} required className="block w-full text-sm text-muted file:mr-3 file:min-h-11 file:cursor-pointer file:rounded-xl file:border file:border-line-strong file:bg-surface file:px-4 file:text-sm file:font-medium file:text-ink hover:file:bg-subtle" onChange={(e) => setFiles([...(e.target.files ?? [])])} />
        </div>
        {err && <p className="notice-error">{err}</p>}
        <div className="flex justify-end gap-2 border-t border-line pt-4">
          <button type="button" className="btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" disabled={!!status}>
            {status ?? "Upload files"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
