"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";

const ERRORS: Record<string, string> = {
  signin_expired: "The sign-in took too long. Please try again.",
  signin_failed: "Google sign-in failed. Please try again.",
  email_not_verified: "Your Google email is not verified.",
};

function ErrorLine() {
  const err = useSearchParams().get("error");
  return err ? <p className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{ERRORS[err] ?? "Sign-in failed."}</p> : null;
}

export function SignIn() {
  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <div className="card w-full max-w-sm text-center">
        <h1 className="mb-1 text-2xl font-semibold text-blue-700">FamHealth</h1>
        <p className="mb-6 text-sm text-gray-600">Your family&apos;s health records in one private place.</p>
        <Suspense>
          <ErrorLine />
        </Suspense>
        <a href="/api/auth/google" className="btn-primary w-full py-3">
          Sign in with Google
        </a>
        <p className="mt-4 text-xs text-gray-500">Only people invited by the family owner can see any records.</p>
      </div>
    </div>
  );
}
