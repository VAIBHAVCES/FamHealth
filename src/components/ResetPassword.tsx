"use client";

import { useSearchParams } from "next/navigation";
import { useState } from "react";
import { api, errorText } from "@/lib/api";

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
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="card w-full max-w-sm space-y-3">
        <h1 className="text-xl font-semibold">Choose a new password</h1>
        <p className="text-sm text-gray-600">You will be signed out on your other devices.</p>
        <div>
          <label className="label" htmlFor="rp-new">
            New password
          </label>
          <input id="rp-new" className="input" type="password" autoComplete="new-password" minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} required />
          <p className="mt-1 text-xs text-gray-500">At least 8 characters.</p>
        </div>
        <div>
          <label className="label" htmlFor="rp-confirm">
            Type it again
          </label>
          <input id="rp-confirm" className="input" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
        </div>
        {err && <p className="rounded-lg bg-red-50 p-2 text-sm text-red-700">{err}</p>}
        <button className="btn-primary w-full py-3" disabled={busy || !token}>
          {busy ? "Saving…" : "Save password and sign in"}
        </button>
        {!token && <p className="text-sm text-red-700">This link is missing its code. Open the link from your email again.</p>}
      </form>
    </div>
  );
}
