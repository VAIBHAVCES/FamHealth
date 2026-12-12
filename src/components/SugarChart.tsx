"use client";

import { useState } from "react";
import { CartesianGrid, Legend, Line, LineChart, ReferenceArea, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import useSWR from "swr";
import { fetcher } from "@/lib/api";
import { fmtDateTime, humanize } from "@/lib/format";
import type { Member } from "@/lib/types";
import { useTheme } from "./theme";

type Obs = { id: string; value: number; unit: string | null; context: string | null; observedAt: string };

const RANGES = [
  { label: "7 days", days: 7 },
  { label: "30 days", days: 30 },
  { label: "90 days", days: 90 },
  { label: "1 year", days: 365 },
];

// Fixed order per reading type (colour follows the type, never its rank). Validated for
// colour-blind separation and contrast on each theme's card surface.
const CONTEXT_COLORS: Record<"light" | "dark", Record<string, string>> = {
  light: { fasting: "#2f6fd6", post_meal: "#c8336a", random: "#7a5bd0", bedtime: "#b86e0b" },
  dark: { fasting: "#5f93ec", post_meal: "#e0628c", random: "#9d84e8", bedtime: "#cc8c2e" },
};
const CHART_INK = {
  light: { grid: "rgba(20,33,28,0.08)", axis: "#5d6b65", band: "#1d7a45", surface: "#ffffff", ink: "#14211c", line: "rgba(20,33,28,0.12)" },
  dark: { grid: "rgba(228,236,232,0.08)", axis: "#95a59e", band: "#6fd39a", surface: "#16211e", ink: "#e4ece8", line: "rgba(228,236,232,0.14)" },
};

/** Sugar over time, one line per reading type; optional target band from member settings. */
export function SugarChart({ member }: { member: Member }) {
  const { resolved } = useTheme();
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

  const colors = CONTEXT_COLORS[resolved];
  const ink = CHART_INK[resolved];

  return (
    <div className="card">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="mr-auto">
          <h3 className="text-lg">Blood sugar</h3>
          <p className="text-sm text-muted">mg/dL</p>
        </div>
        <div role="radiogroup" aria-label="Period" className="flex rounded-xl border border-line bg-subtle p-1">
          {RANGES.map((r) => {
            const on = r.days === days;
            return (
              <button
                key={r.days}
                role="radio"
                aria-checked={on}
                onClick={() => setDays(r.days)}
                className={`min-h-9 rounded-lg px-3 text-sm font-medium whitespace-nowrap ${on ? "bg-surface text-ink shadow-soft ring-1 ring-line" : "text-muted hover:text-ink"}`}
              >
                {r.label}
              </button>
            );
          })}
        </div>
      </div>
      {!data ? (
        <div className="h-64 animate-pulse rounded-xl bg-subtle" aria-busy="true" aria-label="Loading chart" />
      ) : data.length === 0 ? (
        <p className="rounded-xl border border-dashed border-line-strong px-4 py-10 text-center text-sm text-muted">No sugar readings in this period.</p>
      ) : (
        <>
          <dl className="mb-4 grid grid-cols-4 gap-2">
            {[
              ["Readings", values.length],
              ["Average", avg],
              ["Lowest", Math.min(...values)],
              ["Highest", Math.max(...values)],
            ].map(([label, v]) => (
              <div key={label as string} className="min-w-0">
                <dt className="truncate text-xs text-muted sm:text-sm">{label}</dt>
                <dd className="num font-display text-xl font-semibold sm:text-2xl">{v}</dd>
              </div>
            ))}
          </dl>
          <div className="h-64 w-full sm:h-72">
            <ResponsiveContainer>
              <LineChart data={points} margin={{ top: 8, right: 8, bottom: 0, left: -16 }}>
                <CartesianGrid stroke={ink.grid} vertical={false} />
                <XAxis
                  dataKey="t"
                  type="number"
                  scale="time"
                  domain={["dataMin", "dataMax"]}
                  tickFormatter={(t) => new Date(t).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                  fontSize={12}
                  tick={{ fill: ink.axis }}
                  stroke={ink.line}
                  tickLine={false}
                  minTickGap={24}
                />
                <YAxis fontSize={12} domain={["auto", "auto"]} tick={{ fill: ink.axis }} axisLine={false} tickLine={false} />
                {low && high && <ReferenceArea y1={low} y2={high} fill={ink.band} fillOpacity={0.1} />}
                <Tooltip
                  labelFormatter={(t) => fmtDateTime(new Date(t as number))}
                  formatter={(v, n) => [`${v} mg/dL`, humanize(String(n))]}
                  contentStyle={{ background: ink.surface, border: `1px solid ${ink.line}`, borderRadius: 12, color: ink.ink, fontSize: 14 }}
                  labelStyle={{ color: ink.axis, marginBottom: 4 }}
                  itemStyle={{ color: ink.ink }}
                  cursor={{ stroke: ink.line, strokeWidth: 1 }}
                />
                <Legend formatter={(n) => <span style={{ color: ink.ink }}>{humanize(String(n))}</span>} iconType="circle" iconSize={8} />
                {contexts.map((c) => (
                  <Line
                    key={c}
                    dataKey={c}
                    stroke={colors[c] ?? ink.axis}
                    strokeWidth={2}
                    connectNulls
                    dot={{ r: 3, strokeWidth: 2, fill: ink.surface }}
                    activeDot={{ r: 5, strokeWidth: 2, stroke: ink.surface }}
                    isAnimationActive={false}
                  />
                ))}
              </LineChart>
            </ResponsiveContainer>
          </div>
          {low && high && <p className="mt-2 text-sm text-muted">Shaded band: target range {low} to {high}, set in member settings.</p>}
        </>
      )}
    </div>
  );
}
