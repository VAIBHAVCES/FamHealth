"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { createContext, useContext, useMemo, useState } from "react";
import useSWR from "swr";
import { ApiError, api, fetcher } from "@/lib/api";
import type { Me, Member } from "@/lib/types";
import { Avatar } from "./Avatar";
import { SignIn } from "./SignIn";
import { CreateFamily } from "./CreateFamily";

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

const Ctx = createContext<FamilyCtx | null>(null);

export function useFamily() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useFamily outside AppShell");
  return v;
}

const FAMILY_KEY = "fh_family";

export function AppShell({ children }: { children: React.ReactNode }) {
  const { data: me, error, mutate } = useSWR<Me>("/api/me", fetcher, { shouldRetryOnError: false });
  const [chosen, setFamilyIdState] = useState<string | null>(() => (typeof window === "undefined" ? null : localStorage.getItem(FAMILY_KEY)));
  const familyId = me?.families.some((f) => f.id === chosen) ? chosen : (me?.families[0]?.id ?? null);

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

  if (error instanceof ApiError && error.status === 401) return <SignIn />;
  if (error) return <Centered>Could not load FamHealth. Check your connection and refresh.</Centered>;
  if (!me) return <Centered>Loading…</Centered>;
  if (!me.families.length) return <CreateFamily me={me} onCreated={() => mutate()} />;
  if (!value || !members) return <Centered>Loading…</Centered>;

  return (
    <Ctx.Provider value={value}>
      <Header />
      <main className="mx-auto w-full max-w-5xl px-3 pb-24 pt-4 sm:px-6">{children}</main>
      <BottomNav />
    </Ctx.Provider>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen items-center justify-center p-6 text-gray-600">{children}</div>;
}

const NAV = [
  { href: "/", label: "Family" },
  { href: "/documents", label: "Files" },
  { href: "/settings", label: "Settings" },
];

function Header() {
  const { me, familyName, familyId, setFamilyId } = useFamily();
  const pathname = usePathname();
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
        {me.families.length > 1 ? (
          <select className="rounded border border-gray-200 px-2 py-1 text-sm" value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
            {me.families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="truncate text-sm text-gray-500">{familyName}</span>
        )}
        <nav className="ml-auto hidden gap-1 sm:flex">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className={`rounded-lg px-3 py-1.5 text-sm ${pathname === n.href ? "bg-blue-50 text-blue-700" : "text-gray-700 hover:bg-gray-100"}`}>
              {n.label}
            </Link>
          ))}
        </nav>
        <Link href="/settings" className="ml-auto sm:ml-2" title={me.user.email}>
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
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-3 border-t border-gray-200 bg-white sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      {NAV.map((n) => (
        <Link key={n.href} href={n.href} className={`py-3 text-center text-sm ${pathname === n.href ? "font-semibold text-blue-700" : "text-gray-600"}`}>
          {n.label}
        </Link>
      ))}
    </nav>
  );
}
