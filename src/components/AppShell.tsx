"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ApiError, api, fetcher } from "@/lib/api";
import type { Me, Member } from "@/lib/types";
import { Avatar } from "./Avatar";
import { SignIn } from "./SignIn";

type FamilyCtx = {
  me: Me;
  familyId: string;
  familyName: string;
  canEdit: boolean;
  isOwner: boolean;
  members: Member[];
  reloadMembers: () => void;
  setFamilyId: (id: string) => void;
};

type MeCtxValue = { me: Me; reloadMe: () => void };

const Ctx = createContext<FamilyCtx | null>(null);
const MeCtx = createContext<MeCtxValue | null>(null);

/** The current family. Only usable on pages that render inside a family. */
export function useFamily() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFamily outside AppShell");
  return v;
}

/** The current family, or null when the user is not in any family yet. */
export function useOptionalFamily() {
  return useContext(Ctx);
}

export function useMe() {
  const v = useContext(MeCtx);
  if (!v) throw new Error("useMe outside AppShell");
  return v;
}

const FAMILY_KEY = "fh_family";

/**
 * Loads the signed-in user and the current family. `familyId` pins the family (family pages);
 * otherwise the last one picked is used. With `needsFamily={false}` the page renders even when
 * the user belongs to no family yet (the dashboard).
 */
export function AppShell({ children, familyId: pinned, needsFamily = true }: { children: React.ReactNode; familyId?: string; needsFamily?: boolean }) {
  const { data: me, error, mutate } = useSWR<Me>("/api/me", fetcher, { shouldRetryOnError: false });
  const [chosen, setFamilyIdState] = useState<string | null>(() => (typeof window === "undefined" ? null : localStorage.getItem(FAMILY_KEY)));
  const wanted = pinned ?? chosen;
  const familyId = me?.families.some((f) => f.id === wanted) ? wanted : (me?.families[0]?.id ?? null);

  useEffect(() => {
    if (pinned && familyId === pinned && typeof window !== "undefined") localStorage.setItem(FAMILY_KEY, pinned);
  }, [pinned, familyId]);

  const { data: members, mutate: reloadMembers } = useSWR<Member[]>(familyId ? `/api/families/${familyId}/members` : null, fetcher);

  const value = useMemo<FamilyCtx | null>(() => {
    if (!me || !familyId) return null;
    const fam = me.families.find((f) => f.id === familyId);
    if (!fam) return null;
    return {
      me,
      familyId,
      familyName: fam.name,
      canEdit: fam.role !== "viewer",
      isOwner: fam.role === "owner",
      members: members ?? [],
      reloadMembers: () => void reloadMembers(),
      setFamilyId: (id) => {
        localStorage.setItem(FAMILY_KEY, id);
        setFamilyIdState(id);
      },
    };
  }, [me, familyId, members, reloadMembers]);

  const meValue = useMemo<MeCtxValue | null>(() => (me ? { me, reloadMe: () => void mutate() } : null), [me, mutate]);

  if (error instanceof ApiError && error.status === 401) return <SignIn />;
  if (error) return <Centered>Could not load FamHealth. Check your connection and refresh.</Centered>;
  if (!me || !meValue) return <Centered>Loading…</Centered>;
  if (familyId && !members) return <Centered>Loading…</Centered>;

  return (
    <MeCtx.Provider value={meValue}>
      <Ctx.Provider value={value}>
        <Header />
        <main className="mx-auto w-full max-w-5xl px-3 pb-24 pt-4 sm:px-6">
          {pinned && familyId !== pinned ? (
            <div className="card text-sm">
              Family not found.{" "}
              <Link href="/" className="text-blue-700">
                Back to your dashboard
              </Link>
            </div>
          ) : needsFamily && !value ? (
            <div className="card text-sm text-gray-600">
              You are not part of a family yet.{" "}
              <Link href="/" className="text-blue-700">
                Create one from your dashboard
              </Link>
              .
            </div>
          ) : (
            children
          )}
        </main>
        <BottomNav />
      </Ctx.Provider>
    </MeCtx.Provider>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-6 text-gray-600">{children}</div>;
}

function useNav() {
  const family = useOptionalFamily();
  return [
    { href: "/", label: "Home" },
    ...(family
      ? [
          { href: `/families/${family.familyId}`, label: "Family" },
          { href: "/documents", label: "Files" },
          { href: "/settings", label: "Settings" },
        ]
      : []),
  ];
}

function Header() {
  const { me } = useMe();
  const family = useOptionalFamily();
  const nav = useNav();
  const pathname = usePathname();
  const router = useRouter();
  const signOut = async () => {
    await api("/api/auth/logout", { method: "POST", body: {} });
    window.location.href = "/";
  };
  return (
    <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2 sm:px-6">
        <Link href="/" className="text-lg font-semibold text-blue-700">
          FamHealth
        </Link>
        {family &&
          (me.families.length > 1 ? (
            <select
              className="rounded border border-gray-200 px-2 py-1 text-sm"
              value={family.familyId}
              onChange={(e) => {
                family.setFamilyId(e.target.value);
                if (pathname.startsWith("/families/") || pathname.startsWith("/members/")) router.push(`/families/${e.target.value}`);
              }}
              aria-label="Family"
            >
              {me.families.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name}
                </option>
              ))}
            </select>
          ) : (
            <span className="truncate text-sm text-gray-500">{family.familyName}</span>
          ))}
        <nav className="ml-auto hidden gap-1 sm:flex">
          {nav.map((n) => (
            <Link key={n.href} href={n.href} className={`rounded-lg px-3 py-1.5 text-sm ${pathname === n.href ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-100"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/profile" className="ml-auto sm:ml-2" title="Your profile">
          <Avatar user={me.user} size={30} />
        </Link>
        <button onClick={signOut} className="text-sm text-gray-500 hover:text-gray-800" title={me.user.email}>
          Sign out
        </button>
      </div>
    </header>
  );
}

function BottomNav() {
  const pathname = usePathname();
  const nav = useNav();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid border-t border-gray-200 bg-white sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)", gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}>
      {nav.map((n) => (
        <Link key={n.href} href={n.href} className={`py-3 text-center text-sm ${pathname === n.href ? "font-semibold text-blue-700" : "text-gray-600"}`}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
