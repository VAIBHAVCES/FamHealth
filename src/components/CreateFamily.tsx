"use client";

import { useState } from "react";
import { api, errorText } from "@/lib/api";
import type { Me } from "@/lib/types";

export function CreateFamily({ me, onCreated }: { me: Me; onCreated: () => void }) {
  const [name, setName] = useState("");
  const [self, setSelf] = useState(me.user.name ?? "");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST", body: {} });
    window.location.href = "/";
  };

  if (!me.canCreateFamily) {
    return (
      <div className="flex min-h-screen items-center justify-center p-6">
        <div className="card max-w-md text-center">
          <h1 className="mb-2 text-xl font-semibold">Waiting for an invite</h1>
          <p className="text-sm text-gray-600">
            You are signed in as <b>{me.user.email}</b>. Ask your family owner to invite this email from Settings, then sign in again.
          </p>
          <button className="btn-secondary mt-4" onClick={signOut}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      await api("/api/families", { body: { name, addSelfAs: self || undefined } });
      onCreated();
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="card w-full max-w-md space-y-4">
        <h1 className="text-xl font-semibold">Create your family</h1>
        <div>
          <label className="label">Family name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Sharma family" required />
        </div>
        <div>
          <label className="label">Your name (to track your own health too)</label>
          <input className="input" value={self} onChange={(e) => setSelf(e.target.value)} />
        </div>
        {err && <p className="text-sm text-red-700">{err}</p>}
        <button className="btn-primary w-full" disabled={busy}>
          {busy ? "Creating…" : "Create family"}
        </button>
      </form>
    </div>
  );
}
