"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";
import type { Me } from "@/lib/types";

/** Any signed-in user can start a family. They become its owner. */
export function CreateFamily({ me, onCreated }: { me: Me; onCreated: (familyId: string) => void }) {
  const [name, setName] = useState("");
  const [self, setSelf] = useState(me.user.name ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const hasProfile = !!me.selfMemberId;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const f = await api<{ id: string }>("/api/families", { body: { name, addSelfAs: (!hasProfile && self) || undefined } });
      setName("");
      onCreated(f.id);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} className="card space-y-3">
      <h2 className="font-semibold">Create a family</h2>
      <div>
        <label className="label">Family name</label>
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma family" required />
      </div>
      {hasProfile ? (
        <p className="text-sm text-gray-600">Your own health records will show up in this family too.</p>
      ) : (
        <div>
          <label className="label">Your name (to track your own health too)</label>
          <input className="input" value={self} onChange={(e) => setSelf(e.target.value)} />
        </div>
      )}
      {err && <p className="text-sm text-red-700">{err}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? "Creating…" : "Create family"}
      </button>
    </form>
  );
}
