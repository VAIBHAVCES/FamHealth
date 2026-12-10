"use client";

import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDateTime, humanize } from "@/lib/format";
import type { Member } from "@/lib/types";

type Obs = { id: string; value: number; unit: string | null; context: string | null; observedAt: string };

const RANGES = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "1 year", days: 365 },
];

const CONTEXT_COLORS: Record<string, string> = { fasting: "#2563eb", post_meal: "#dc2626", random: "#7c3aed", bedtime: "#0d9488" };

/** Sugar over time, one line per reading type; optional target band from member settings. */
export function SugarChart({ member }: { member: Member }) {
  const [days, setDays] = useState(30);
  const [to] = useState(() => new Date(Date.now() + 60_000));
  const from = new Date(to.getTime() - days * 86400000);
  const { data } = useSWR<Obs[]>(`/api/members/${member.id}/observations?code=glucose&from=${from.toISOString()}&to=${to.toISOString()}`, fetcher);

  const contexts = [...new Set((data ?? []).map((d) => d.context ?? "random"))];
  const points = (data ?? []).map((d) => ({ t: new Date(d.observedAt).getTime(), [d.context ?? "random"]: d.value }));
  const low = Number(member.attrs.sugarTargetLow) || null;
  const high = Number(member.attrs.sugarTargetHigh) || null;
  const values = (data ?? []).map((d) => d.value);
  const avg = values.length ? Math.round(values.reduce((a, b) => a + b, 0) / values.length) : null;

  return (
    <div className="card">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h3 className="font-semibold">Blood sugar (mg/dL)</h3>
        <div className="ml-auto flex gap-1">
          {RANGES.map((r) => (
            <button key={r.days} onClick={() => setDays(r.days)} className={`rounded-full px-3 py-1 text-xs ${r.days === days ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>
      {!data ? (
        <p className="text-sm text-gray-500">Loading…</p>
      ) : data.length === 0 ? (
        <p className="text-sm text-gray-500">No sugar readings in this period.</p>
      ) : (
        <>
          <p className="mb-2 text-sm text-gray-600">
            {values.length} readings · average {avg} · lowest {Math.min(...values)} · highest {Math.max(...values)}
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer>
              <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke="#eee" />
                <XAxis dataKey="t" type="number" scale="time" domain={["dataMin", "dataMax"]} tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} fontSize={12} />
                <YAxis fontSize={12} domain={["auto", "auto"]} />
                {low && high && <ReferenceArea y1={low} y2={high} fill="#16a34a" fillOpacity={0.08} />}
                <Tooltip labelFormatter={(t) => fmtDateTime(new Date(t as number))} formatter={(v, n) => [`${v} mg/dL`, humanize(String(n))]} />
                <Legend formatter={(n) => humanize(String(n))} />
                {contexts.map((c) => (
                  <Line key={c} dataKey={c} stroke={CONTEXT_COLORS[c] ?? "#555"} connectNulls dot={{ r: 3 }} isAnimationActive={false} />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {low && high && <p className="mt-1 text-xs text-gray-500">Green band: target range {low} to {high} set in member settings.</p>}
        </>
      )}
    </div>
  );
}
