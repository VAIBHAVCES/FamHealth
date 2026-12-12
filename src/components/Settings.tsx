"use client";

import { useState } from "react";
import useSWR from "swr";
import { api, errorText, fetcher } from "@/lib/api";
import { humanize } from "@/lib/format";
import type { Member } from "@/lib/types";
import { Mail, UserPlus } from "lucide-react";
import { useFamily } from "./AppShell";
import { Avatar } from "./Avatar";
import { ConfirmDialog } from "./ConfirmDialog";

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
  const [confirm, setConfirm] = useState<Confirm | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(errorText(e));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <h1 className="text-3xl">Settings</h1>
        <p className="mt-1 text-muted">Who is tracked in this family, and who can sign in to see their records.</p>
      </div>
      {err && (
        <p className="notice-error" role="alert">
          {err}
        </p>
      )}

      <section className="card space-y-4" aria-labelledby="s-members">
        <div>
          <h2 id="s-members" className="text-xl">
            Family members
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted">People whose health is tracked. They do not need to sign in. Anyone here who signs in also brings their own records, which every family they belong to can see.</p>
        </div>
        {members.length > 0 && (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {members.map((m) => (
              <MemberRow key={m.id} onConfirm={setConfirm} member={m} canEdit={!!m.canEdit} isOwner={!!m.isOwner && !m.sharedFrom} onChanged={reloadMembers} onError={setErr} />
            ))}
          </ul>
        )}
        {canEdit && (
          <form
            className="flex flex-col gap-2 sm:flex-row sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api(`/api/families/${familyId}/members`, { body: { name } });
                setName("");
                reloadMembers();
              });
            }}
          >
            <div className="flex-1">
              <label className="label" htmlFor="s-new-member">
                New member&apos;s name
              </label>
              <input id="s-new-member" className="input" placeholder="e.g. Papa" value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
            <button className="btn-primary whitespace-nowrap">
              <UserPlus size={16} aria-hidden />
              Add member
            </button>
          </form>
        )}
      </section>

      <section className="card space-y-4" aria-labelledby="s-access">
        <div>
          <h2 id="s-access" className="text-xl">
            Who can sign in
          </h2>
          <p className="mt-1 max-w-prose text-sm text-muted">Everyone with access sees every member&apos;s records. Viewers cannot change anything.</p>
        </div>
        <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line text-sm">
          {!access && <li className="h-14 animate-pulse bg-subtle" aria-busy="true" aria-label="Loading" />}
          {access?.users.map((u) => (
            <li key={u.userId} className="flex items-center gap-3 px-4 py-3">
              <Avatar user={{ email: u.email, name: u.name, avatarUrl: null }} size={36} />
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{u.name ?? u.email}</span>
                <span className="block truncate text-muted">{u.email}</span>
              </span>
              <span className="shrink-0 text-muted">{roleLabel(u.role)}</span>
              {isOwner && u.userId !== me.user.id && (
                <button
                  className="link-danger px-1"
                  onClick={() =>
                    setConfirm({
                      title: `Remove ${u.name ?? u.email}'s access?`,
                      body: "They will no longer be able to sign in to this family or see its records.",
                      label: "Remove access",
                      run: () => run(async () => (await api(`/api/families/${familyId}/access/${u.userId}`, { method: "DELETE" }), mutate())),
                    })
                  }
                >
                  Remove access
                </button>
              )}
            </li>
          ))}
          {access?.invites.map((i) => (
            <li key={i.id} className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-full border border-dashed border-line-strong text-muted">
                <Mail size={16} aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{i.email}</span>
                <span className="block text-muted">Invite sent · {roleLabel(i.role)}</span>
              </span>
              {isOwner && (
                <button
                  className="link-danger px-1"
                  onClick={() =>
                    setConfirm({
                      title: `Cancel the invite to ${i.email}?`,
                      body: "The invite link will stop working. You can invite them again later.",
                      label: "Cancel invite",
                      run: () => run(async () => (await api(`/api/families/${familyId}/invites/${i.id}`, { method: "DELETE" }), mutate())),
                    })
                  }
                >
                  Cancel invite
                </button>
              )}
            </li>
          ))}
        </ul>
        {isOwner && (
          <form
            className="grid gap-2 sm:grid-cols-[1fr_160px_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api(`/api/families/${familyId}/invites`, { body: { email, role } });
                setEmail("");
                mutate();
              });
            }}
          >
            <div>
              <label className="label" htmlFor="s-invite-email">
                Their email
              </label>
              <input id="s-invite-email" className="input" type="email" placeholder="name@example.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </div>
            <div>
              <label className="label" htmlFor="s-invite-role">
                Access
              </label>
              <select id="s-invite-role" className="input" value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="member">Can edit</option>
                <option value="viewer">View only</option>
                <option value="owner">Owner</option>
              </select>
            </div>
            <button className="btn-primary">Send invite</button>
          </form>
        )}
      </section>
      {confirm && (
        <ConfirmDialog
          title={confirm.title}
          body={confirm.body}
          confirmLabel={confirm.label}
          onCancel={() => setConfirm(null)}
          onConfirm={async () => {
            await confirm.run();
            setConfirm(null);
          }}
        />
      )}
    </div>
  );
}

type Confirm = { title: string; body: string; label: string; run: () => Promise<unknown> };

function roleLabel(role: string) {
  return role === "member" ? "Can edit" : role === "viewer" ? "View only" : humanize(role);
}

function MemberRow({ member, canEdit, isOwner, onChanged, onError, onConfirm }: { member: Member; canEdit: boolean; isOwner: boolean; onChanged: () => void; onError: (s: string) => void; onConfirm: (c: Confirm) => void }) {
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
    try {
      await api(`/api/members/${member.id}`, { method: "DELETE" });
      onChanged();
    } catch (e) {
      onError(errorText(e));
    }
  };
  return (
    <li className="px-4 py-3 text-sm">
      <div className="flex items-center gap-3">
        <Avatar user={{ email: member.id, name: member.name, avatarUrl: null }} size={36} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{member.name}</span>
          {member.sharedFrom && <span className="block truncate text-muted">Shared from {member.sharedFrom}</span>}
        </span>
        {canEdit && (
          <button className="link px-1" onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? "Close" : "Edit"}
          </button>
        )}
        {isOwner && (
          <button
            className="link-danger px-1"
            onClick={() => onConfirm({ title: `Remove ${member.name}?`, body: "Their records will be hidden from this family.", label: "Remove member", run: remove })}
          >
            Remove
          </button>
        )}
      </div>
      {open && (
        <div className="mt-3 grid gap-3 rounded-xl bg-subtle p-3 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor={`m-${member.id}-name`}>
              Name
            </label>
            <input id={`m-${member.id}-name`} className="input" value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`m-${member.id}-dob`}>
              Date of birth
            </label>
            <input id={`m-${member.id}-dob`} className="input" type="date" value={dob} onChange={(e) => setDob(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`m-${member.id}-low`}>
              Sugar target, low (mg/dL)
            </label>
            <input id={`m-${member.id}-low`} className="input" type="number" inputMode="numeric" placeholder="e.g. 80" value={low} onChange={(e) => setLow(e.target.value)} />
          </div>
          <div>
            <label className="label" htmlFor={`m-${member.id}-high`}>
              Sugar target, high (mg/dL)
            </label>
            <input id={`m-${member.id}-high`} className="input" type="number" inputMode="numeric" placeholder="e.g. 140" value={high} onChange={(e) => setHigh(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <button className="btn-secondary" onClick={() => setOpen(false)}>
              Cancel
            </button>
            <button className="btn-primary" onClick={save}>
              Save changes
            </button>
          </div>
        </div>
      )}
    </li>
  );
}
