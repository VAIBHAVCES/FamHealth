"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { Dashboard as DashboardData } from "@/lib/types";
import { ChevronRight } from "lucide-react";
import { useMe, useOptionalFamily } from "./AppShell";
import { Avatar } from "./Avatar";
import { CreateFamily } from "./CreateFamily";
import { MemberSummaryCard } from "./MemberSummaryCard";

/** Landing page for every signed-in user: their own health, their families, and a way to start one. */
export function Dashboard() {
  const { me, reloadMe } = useMe();
  const family = useOptionalFamily();
  const router = useRouter();
  const { data, mutate } = useSWR<DashboardData>("/api/dashboard", fetcher);
  const reload = () => {
    reloadMe();
    void mutate();
  };

  const first = me.user.name ? me.user.name.split(" ")[0] : null;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long" });

  return (
    <div className="space-y-10">
      <header>
        <p className="eyebrow">{today}</p>
        <h1 className="mt-1 text-3xl sm:text-4xl">{first ? `Hello, ${first}` : "Hello"}</h1>
      </header>

      <section className="space-y-4" aria-labelledby="my-health">
        <h2 id="my-health" className="text-xl">
          My health
        </h2>
        {!data ? (
          <div className="card h-48 animate-pulse" aria-busy="true" aria-label="Loading" />
        ) : data.self ? (
          <>
            <MemberSummaryCard member={data.self} />
            {data.families.length > 1 && <p className="text-sm text-muted">Everyone in your {data.families.length} families can see these records.</p>}
          </>
        ) : data.families.length ? (
          <StartTracking families={data.families} defaultName={me.user.name ?? ""} onDone={reload} />
        ) : (
          <p className="card text-muted">Create a family below to start tracking your own health.</p>
        )}
      </section>

      <section className="space-y-4" aria-labelledby="your-families">
        <h2 id="your-families" className="text-xl">
          Your families
        </h2>
        {!data ? (
          <div className="card h-28 animate-pulse" aria-busy="true" aria-label="Loading" />
        ) : data.families.length === 0 ? (
          <p className="card text-muted">You are not part of any family yet. Create one below, or ask a family owner to invite {me.user.email}.</p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {data.families.map((f) => (
              <Link key={f.id} href={`/families/${f.id}`} onClick={() => family?.setFamilyId(f.id)} className="card-link group">
                <div className="flex items-start gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-lg">{f.name}</h3>
                    <p className="text-sm text-muted">{f.role === "member" ? "You can edit" : f.role === "viewer" ? "View only" : humanize(f.role)}</p>
                  </div>
                  <ChevronRight size={20} className="mt-1 text-muted transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden />
                </div>
                {f.members.length === 0 ? (
                  <p className="mt-4 text-sm text-muted">No members yet</p>
                ) : (
                  <div className="mt-4 flex items-center gap-3">
                    <div className="flex -space-x-1.5">
                      {f.members.slice(0, 5).map((m) => (
                        <span key={m.id} className="rounded-full ring-2 ring-surface">
                          <Avatar user={{ email: m.id, name: m.name, avatarUrl: null }} size={32} />
                        </span>
                      ))}
                    </div>
                    <p className="min-w-0 truncate text-sm text-ink-2">{f.members.map((m) => (m.userId === me.user.id ? `${m.name} (you)` : m.name)).join(", ")}</p>
                  </div>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      <CreateFamily
        me={me}
        onCreated={(id) => {
          reload();
          family?.setFamilyId(id);
          router.push(`/families/${id}`);
        }}
      />
    </div>
  );
}

function StartTracking({ families, defaultName, onDone }: { families: DashboardData["families"]; defaultName: string; onDone: () => void }) {
  const [name, setName] = useState(defaultName);
  const [familyId, setFamilyId] = useState(families[0].id);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form
      className="card space-y-3"
      onSubmit={async (e) => {
        e.preventDefault();
        setErr(null);
        try {
          await api("/api/me/self", { body: { familyId, name } });
          onDone();
        } catch (e) {
          setErr(errorText(e));
        }
      }}
    >
      <p className="text-ink-2">Track your own health. Your records will be visible to every family you are part of.</p>
      <div className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]">
        <div>
          <label className="label" htmlFor="st-name">Your name</label>
          <input id="st-name" className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        {families.length > 1 && (
          <div>
          <label className="label" htmlFor="st-family">Main family</label>
          <select id="st-family" className="input" value={familyId} onChange={(e) => setFamilyId(e.target.value)}>
            {families.map((f) => (
              <option key={f.id} value={f.id}>
                {f.name}
              </option>
            ))}
          </select>
          </div>
        )}
        <button className="btn-primary whitespace-nowrap">Start tracking</button>
      </div>
      {err && <p className="notice-error">{err}</p>}
    </form>
  );
}
