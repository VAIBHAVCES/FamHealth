"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorText } from "@/lib/api";
import { Logo } from "./Logo";

export function ResetPassword() {
  const token = useSearchParams().get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setErr("The two passwords do not match.");
    setErr(null);
    setBusy(true);
    try {
      await api("/api/auth/reset-password", { body: { token, password } });
      window.location.href = "/";
    } catch (e) {
      setErr(errorText(e));
      setBusy(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-4">
        <div className="mb-2 flex justify-center">
          <Logo size={44} />
        </div>
        <h1 className="text-2xl">Choose a new password</h1>
        <p className="text-sm text-muted">You will be signed out on your other devices.</p>
        <div>
          <label className="label" htmlFor="rp-new">
            New password
          </label>
          <input id="rp-new" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="mt-1.5 text-xs text-muted">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="rp-confirm">
            Type it again
          </label>
          <input id="rp-confirm" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        {err && <p className="notice-error" role="alert">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy}>
          {busy ? "Saving…" : "Save password and sign in"}
        </button>
        {!token && <p className="notice-error">This link is missing its code. Open the link from your email again.</p>}
      </form>
    </div>
  );
}
