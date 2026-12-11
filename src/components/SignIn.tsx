"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { api, errorText } from "@/lib/api";
import { Logo } from "./Logo";
import { ThemeToggle } from "./theme";

const ERRORS: Record<string, string> = {
  signin_expired: "The sign-in took too long. Please try again.",
  signin_failed: "Sign-in failed. Please try again.",
  email_not_verified: "Your Google email is not verified.",
  link_invalid: "That link has expired or was already used. Sign in to get a new one.",
};

function ErrorLine() {
  const err = useSearchParams().get("error");
  return err ? <p className="notice-error mb-4" role="alert">{ERRORS[err] ?? "Sign-in failed."}</p> : null;
}

type Mode = "signin" | "signup" | "forgot";

export function SignIn() {
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const switchTo = (m: Mode) => {
    setMode(m);
    setErr(null);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      if (mode === "signin") {
        await api("/api/auth/signin", { body: { email, password } });
        window.location.href = "/";
        return;
      }
      if (mode === "signup") {
        await api("/api/auth/signup", { body: { name, email, password } });
        setSent(`We sent a confirmation link to ${email}. Open it to finish creating your account.`);
      } else {
        await api("/api/auth/forgot-password", { body: { email } });
        setSent(`If ${email} has an account, we sent it a link to choose a new password.`);
      }
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <div className="absolute right-3 top-3">
        <ThemeToggle />
      </div>
      <div className="w-full max-w-sm">
        <div className="mb-8 flex flex-col items-center text-center">
          <Logo size={48} />
          <h1 className="mt-4 text-3xl">FamHealth</h1>
          <p className="mt-2 text-muted">Your family&apos;s health records in one private place.</p>
        </div>
      <div className="card">
        <h2 className="mb-5 text-xl">{mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account" : "Reset your password"}</h2>
        <Suspense>
          <ErrorLine />
        </Suspense>

        {sent ? (
          <div className="space-y-4 text-center">
            <p className="notice-info">{sent}</p>
            <p className="text-sm text-muted">No email? Check your spam folder, or wait a minute and try again.</p>
            <button
              className="btn-secondary w-full"
              onClick={() => {
                setSent(null);
                switchTo("signin");
              }}
            >
              Back to sign in
            </button>
          </div>
        ) : (
          <>
            <a href="/api/auth/google" className="btn-secondary w-full py-3">
              <GoogleMark /> Continue with Google
            </a>
            <div className="my-5 flex items-center gap-3 text-sm text-muted">
              <span className="h-px flex-1 bg-line" /> or use email <span className="h-px flex-1 bg-line" />
            </div>
            <form onSubmit={submit} className="space-y-4">
              {mode === "signup" && (
                <div>
                  <label className="label" htmlFor="su-name">
                    Your name
                  </label>
                  <input id="su-name" className="input" autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
              )}
              <div>
                <label className="label" htmlFor="su-email">
                  Email
                </label>
                <input
                  id="su-email"
                  className="input"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              {mode !== "forgot" && (
                <div>
                  <label className="label" htmlFor="su-password">
                    Password
                  </label>
                  <input
                    id="su-password"
                    className="input"
                    type="password"
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    minLength={mode === "signup" ? 8 : undefined}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  {mode === "signup" && <p className="mt-1.5 text-xs text-muted">At least 8 characters.</p>}
                </div>
              )}
              {err && <p className="notice-error" role="alert">{err}</p>}
              <button className="btn-primary w-full py-3" disabled={busy}>
                {busy ? "Please wait…" : mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link"}
              </button>
            </form>
            <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
              {mode === "signin" ? (
                <>
                  <button className="link" onClick={() => switchTo("signup")}>
                    Create an account
                  </button>
                  <button className="link text-muted" onClick={() => switchTo("forgot")}>
                    Forgot password?
                  </button>
                </>
              ) : (
                <button className="link" onClick={() => switchTo("signin")}>
                  I already have an account
                </button>
              )}
            </div>
          </>
        )}
      </div>
        <p className="mt-6 text-center text-sm text-muted">Only people invited by the family owner can see any records.</p>
      </div>
    </div>
  );
}

function GoogleMark() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}
