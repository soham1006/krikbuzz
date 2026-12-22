"use client";

import React, { useMemo } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { OverSummary } from "@krikbuzz/shared";

export function MatchChart({ overs }: { overs: OverSummary[] }) {
  const data = useMemo(() => {
    return [...overs]
      .sort((a, b) => a.over - b.over)
      .slice(-20)
      .map((ov) => ({
        over: `Ov ${ov.over}`,
        overNum: ov.over,
        runs: ov.runs,
        wickets: ov.wickets,
        bowler: ov.bowler,
      }));
  }, [overs]);

  if (data.length === 0) {
    return (
      <div className="flex h-44 items-center justify-center rounded-md border border-dashed border-line-strong bg-bg-secondary/50 text-xs text-ink-secondary">
        Over-by-over run distribution will appear as overs progress.
      </div>
    );
  }

  return (
    <figure className="w-full">
      <div className="h-48 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
            <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="overNum"
              tick={{ fill: "#8995A8", fontSize: 11 }}
              axisLine={{ stroke: "#1E293B" }}
              tickLine={false}
            />
            <YAxis
              allowDecimals={false}
              tick={{ fill: "#8995A8", fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(199, 244, 100, 0.06)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return (
                  <div className="rounded-md border border-line-strong bg-bg-card px-3 py-2 text-xs shadow-card">
                    <p className="font-semibold text-ink-primary">
                      Over {d.overNum} • {d.bowler}
                    </p>
                    <p className="num mt-1 text-accent-lime">
                      {d.runs} run{d.runs === 1 ? "" : "s"}
                      {d.wickets > 0 ? ` • ${d.wickets} wicket${d.wickets === 1 ? "" : "s"}` : ""}
                    </p>
                  </div>
                );
              }}
            />
            <Bar dataKey="runs" radius={[3, 3, 0, 0]} maxBarSize={26}>
              {data.map((entry) => (
                <Cell
                  key={`over-${entry.overNum}`}
                  fill={
                    entry.wickets > 0
                      ? "#FF4D5E"
                      : entry.runs >= 11
                        ? "#C7F464"
                        : entry.runs >= 6
                          ? "#38D9F5"
                          : "#475569"
                  }
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
      <figcaption className="mt-2 flex flex-wrap items-center gap-4 text-[11px] text-ink-secondary">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent-lime" /> 11+ runs
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent-cyan" /> 6–10 runs
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-accent-wicket" /> Wicket over
        </span>
      </figcaption>
    </figure>
  );
}
