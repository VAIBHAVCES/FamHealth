"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import useSWR from "swr";
import { ApiError, api, fetcher } from "@/lib/api";
import type { Me, Member } from "@/lib/types";
import { ChevronDown, FolderOpen, House, LogOut, SlidersHorizontal, Users } from "lucide-react";
import { Avatar } from "./Avatar";
import { Logo } from "./Logo";
import { ThemeToggle } from "./theme";
import { Tip } from "./Tip";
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
        <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pb-16 sm:pt-8">
          {pinned && familyId !== pinned ? (
            <div className="card text-sm">
              Family not found.{" "}
              <Link href="/" className="link">
                Back to your dashboard
              </Link>
            </div>
          ) : needsFamily && !value ? (
            <div className="card text-sm text-muted">
              You are not part of a family yet.{" "}
              <Link href="/" className="link">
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
  return <div className="flex min-h-screen items-center justify-center p-6 text-muted">{children}</div>;
}

function useNav() {
  const family = useOptionalFamily();
  return [
    { href: "/", label: "Home", Icon: House },
    ...(family
      ? [
          { href: `/families/${family.familyId}`, label: "Family", Icon: Users },
          { href: "/documents", label: "Files", Icon: FolderOpen },
          { href: "/settings", label: "Settings", Icon: SlidersHorizontal },
        ]
      : []),
  ];
}

function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(href + "/");
}

export async function signOut() {
  await api("/api/auth/logout", { method: "POST", body: {} });
  window.location.href = "/";
}

function Header() {
  const { me } = useMe();
  const family = useOptionalFamily();
  const nav = useNav();
  const pathname = usePathname();
  const router = useRouter();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-canvas" style={{ paddingTop: "env(safe-area-inset-top)" }}>
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-2 px-4 sm:gap-3 sm:px-6">
        <Link href="/" className="flex min-h-11 items-center gap-2.5 rounded-xl pr-1" aria-label="FamHealth home">
          <Logo />
          <span className="font-display text-lg font-semibold tracking-tight text-ink max-sm:hidden">FamHealth</span>
        </Link>
        {family && (
          <span className="mx-1 h-6 w-px bg-line-strong max-sm:hidden" aria-hidden />
        )}
        {family &&
          (me.families.length > 1 ? (
            <label className="relative flex min-w-0 items-center">
              <span className="sr-only">Family</span>
              <select
                className="min-h-11 min-w-0 max-w-44 appearance-none truncate rounded-xl border border-transparent bg-transparent py-1 pl-2 pr-7 text-sm font-medium text-ink-2 hover:border-line-strong focus:border-accent"
                value={family.familyId}
                onChange={(e) => {
                  family.setFamilyId(e.target.value);
                  if (pathname.startsWith("/families/") || pathname.startsWith("/members/")) router.push(`/families/${e.target.value}`);
                }}
              >
                {me.families.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} className="pointer-events-none absolute right-2 text-muted" aria-hidden />
            </label>
          ) : (
            <span className="min-w-0 truncate text-sm font-medium text-ink-2">{family.familyName}</span>
          ))}
        <nav className="ml-auto flex items-center gap-1 max-sm:hidden" aria-label="Main">
          {nav.map((n) => {
            const on = isActive(pathname, n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={on ? "page" : undefined}
                className={`flex min-h-10 items-center rounded-xl px-3.5 text-sm font-medium ${on ? "bg-accent-soft text-accent-ink" : "text-muted hover:bg-subtle hover:text-ink"}`}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1 sm:ml-2">
          <ThemeToggle />
          <Tip label="Your profile" align="end">
            <Link href="/profile" className="flex size-11 items-center justify-center rounded-full" aria-label="Your profile">
              <Avatar user={me.user} size={32} />
            </Link>
          </Tip>
          <span className="max-sm:hidden">
            <Tip label={`Sign out ${me.user.email}`} align="end">
              <button onClick={signOut} className="btn-icon" aria-label="Sign out">
                <LogOut size={20} aria-hidden />
              </button>
            </Tip>
          </span>
        </div>
      </div>
    </header>
  );
}

function BottomNav() {
  const pathname = usePathname();
  const nav = useNav();
  return (
    <nav
      aria-label="Main"
      className="fixed inset-x-0 bottom-0 z-20 grid border-t border-line bg-surface sm:hidden"
      style={{ paddingBottom: "env(safe-area-inset-bottom)", gridTemplateColumns: `repeat(${nav.length}, minmax(0, 1fr))` }}
    >
      {nav.map(({ href, label, Icon }) => {
        const on = isActive(pathname, href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium ${on ? "text-accent" : "text-muted"}`}>
            <span className={`flex h-8 w-14 items-center justify-center rounded-full ${on ? "bg-accent-soft" : ""}`}>
              <Icon size={20} strokeWidth={on ? 2.25 : 1.75} aria-hidden />
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
