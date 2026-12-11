"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { Dashboard as DashboardData } from "@/lib/types";
import { useMe, useOptionalFamily } from "./AppShell";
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

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Hi{me.user.name ? `, ${me.user.name.split(" ")[0]}` : ""}</h1>

      <section className="space-y-3">
        <h2 className="font-semibold">My health</h2>
        {!data ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : data.self ? (
          <>
            <MemberSummaryCard member={data.self} />
            {data.families.length > 1 && <p className="text-xs text-gray-500">Everyone in your {data.families.length} families can see these records.</p>}
          </>
        ) : data.families.length ? (
          <StartTracking families={data.families} defaultName={me.user.name ?? ""} onDone={reload} />
        ) : (
          <p className="card text-sm text-gray-600">Create a family below to start tracking your own health.</p>
        )}
      </section>

      <section className="space-y-3">
        <h2 className="font-semibold">Your families</h2>
        {!data ? (
          <p className="text-sm text-gray-500">Loading…</p>
        ) : data.families.length === 0 ? (
          <p className="card text-sm text-gray-600">You are not part of any family yet. Create one below, or ask a family owner to invite {me.user.email}.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {data.families.map((f) => (
              <Link key={f.id} href={`/families/${f.id}`} onClick={() => family?.setFamilyId(f.id)} className="card block hover:border-blue-300">
                <div className="mb-1 flex items-baseline justify-between gap-2">
                  <h3 className="text-lg font-semibold">{f.name}</h3>
                  <span className="text-xs text-gray-500">{f.role === "member" ? "Can edit" : humanize(f.role)}</span>
                </div>
                <p className="text-sm text-gray-600">
                  {f.members.length === 0 ? "No members yet" : f.members.map((m) => (m.userId === me.user.id ? `${m.name} (you)` : m.name)).join(", ")}
                </p>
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
      <p className="text-sm text-gray-600">Track your own health. Your records will be visible to every family you are part of.</p>
      <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto]">
        <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" aria-label="Your name" required />
        {families.length > 1 && (
          <select className="input" value={familyId} onChange={(e) => setFamilyId(e.target.value)} aria-label="Main family">
            {families.map((f) => (
              <option key={f.id} value={f.id}>
                Main family: {f.name}
              </option>
            ))}
          </select>
        )}
        <button className="btn-primary whitespace-nowrap">Start tracking</button>
      </div>
      {err && <p className="text-sm text-red-700">{err}</p>}
    </form>
  );
}
