"use client";

import { useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { Member } from "@/lib/types";
import { useFamily } from "./AppShell";

type Access = {
  users: { userId: string; email: string; name: string | null; role: string }[];
  invites: { id: string; email: string; role: string }[];
};

export function Settings() {
  const { familyId, members, reloadMembers, isOwner, canEdit, me } = useFamily();
  const { data: access, mutate } = useSWR<Access>(`/api/families/${familyId}/access`, fetcher);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("member");
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>
      {err && <p className="rounded bg-red-50 p-2 text-sm text-red-700">{err}</p>}

      <section className="card space-y-3">
        <h2 className="font-semibold">Family members</h2>
        <p className="text-sm text-gray-600">People whose health is tracked. They do not need to sign in. Anyone here who signs in also brings their own records, which every family they belong to can see.</p>
        <ul className="divide-y">
          {members.map((m) => (
            <MemberRow key={m.id} member={m} canEdit={!!m.canEdit} isOwner={!!m.isOwner && !m.sharedFrom} onChanged={reloadMembers} onError={setErr} />
          ))}
        </ul>
        {canEdit && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api(`/api/families/${familyId}/members`, { body: { name } });
                setName("");
                reloadMembers();
              });
            }}
          >
            <input className="input" placeholder="Name, e.g. Papa" value={name} onChange={(e) => setName(e.target.value)} required />
            <button className="btn-primary whitespace-nowrap">Add member</button>
          </form>
        )}
      </section>

      <section className="card space-y-3">
        <h2 className="font-semibold">Who can sign in</h2>
        <p className="text-sm text-gray-600">Everyone with access sees every member&apos;s records. Viewers cannot change anything.</p>
        <ul className="divide-y text-sm">
          {access?.users.map((u) => (
            <li key={u.userId} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">
                {u.name ?? u.email} <span className="text-gray-500">{u.email}</span>
              </span>
              <span className="text-gray-600">{humanize(u.role)}</span>
              {isOwner && u.userId !== me.user.id && (
                <button className="text-red-700" onClick={() => run(async () => (await api(`/api/families/${familyId}/access/${u.userId}`, { method: "DELETE" }), mutate()))}>
                  Remove
                </button>
              )}
            </li>
          ))}
          {access?.invites.map((i) => (
            <li key={i.id} className="flex items-center gap-2 py-2">
              <span className="min-w-0 flex-1 truncate">{i.email}</span>
              <span className="text-gray-500">Invited · {humanize(i.role)}</span>
              {isOwner && (
                <button className="text-red-700" onClick={() => run(async () => (await api(`/api/families/${familyId}/invites/${i.id}`, { method: "DELETE" }), mutate()))}>
                  Cancel
                </button>
              )}
            </li>
          ))}
        </ul>
        {isOwner && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_140px_auto]"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api(`/api/families/${familyId}/invites`, { body: { email, role } });
                setEmail("");
                mutate();
              });
            }}
          >
            <input className="input" type="email" placeholder="Their Google email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            <select className="input" value={role} onChange={(e) => setRole(e.target.value)}>
              <option value="member">Can edit</option>
              <option value="viewer">View only</option>
              <option value="owner">Owner</option>
            </select>
            <button className="btn-primary">Invite</button>
          </form>
        )}
      </section>
    </div>
  );
}

function MemberRow({ member, canEdit, isOwner, onChanged, onError }: { member: Member; canEdit: boolean; isOwner: boolean; onChanged: () => void; onError: (s: string) => void }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState(member.name);
  const [dob, setDob] = useState(member.dob ?? "");
  const [low, setLow] = useState(String(member.attrs.sugarTargetLow ?? ""));
  const [high, setHigh] = useState(String(member.attrs.sugarTargetHigh ?? ""));
  const save = async () => {
    try {
      await api(`/api/members/${member.id}`, {
        method: "PATCH",
        body: { name, dob: dob || null, attrs: { sugarTargetLow: low ? Number(low) : null, sugarTargetHigh: high ? Number(high) : null } },
      });
      setOpen(false);
      onChanged();
    } catch (e) {
      onError(errorText(e));
    }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${member.name}? Their records will be hidden.`)) return;
    try {
      await api(`/api/members/${member.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      onError(errorText(e));
    }
  };
  return (
    <li className="py-2 text-sm">
      <div className="flex items-center gap-2">
        <span className="flex-1 font-medium">
          {member.name}
          {member.sharedFrom && <span className="ml-2 text-xs font-normal text-gray-500">from {member.sharedFrom}</span>}
        </span>
        {canEdit && (
          <button className="text-blue-700" onClick={() => setOpen(!open)}>
            {open ? "Close" : "Edit"}
          </button>
        )}
        {isOwner && (
          <button className="text-red-700" onClick={remove}>
            Remove
          </button>
        )}
      </div>
      {open && (
        <div className="mt-2 grid gap-2 sm:grid-cols-4">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} aria-label="Name" />
          <input className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} aria-label="Date of birth" />
          <input className="input" type="number" placeholder="Sugar target low" value={low} onChange={(e) => setLow(e.target.value)} />
          <input className="input" type="number" placeholder="Sugar target high" value={high} onChange={(e) => setHigh(e.target.value)} />
          <button className="btn-primary sm:col-span-4 sm:justify-self-end" onClick={save}>
            Save
          </button>
        </div>
      )}
    </li>
  );
}
