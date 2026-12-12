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
    <form onSubmit={submit} className="card space-y-4">
      <div>
        <h2 className="text-xl">Create a family</h2>
        <p className="mt-1 text-sm text-muted">You become its owner and can invite others.</p>
      </div>
      <div>
        <label className="label" htmlFor="cf-name">Family name</label>
        <input id="cf-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma family" required />
      </div>
      {hasProfile ? (
        <p className="text-sm text-muted">Your own health records will show up in this family too.</p>
      ) : (
        <div>
          <label className="label" htmlFor="cf-self">Your name (to track your own health too)</label>
          <input id="cf-self" className="input" value={self} onChange={(e) => setSelf(e.target.value)} />
        </div>
      )}
      {err && <p className="notice-error">{err}</p>}
      <button className="btn-primary w-full sm:w-auto" disabled={busy}>
        {busy ? "Creating…" : "Create family"}
      </button>
    </form>
  );
}
