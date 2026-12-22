"use client";

import React, { useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { InningsSummary, MatchScoreboard } from "@krikbuzz/shared";
import { cn } from "@/lib/utils";

function InningsTables({ innings }: { innings: InningsSummary }) {
  const playedBatters = innings.batters.filter((b) => b.balls > 0 || b.runs > 0 || b.isOut || b.isStriker || b.isNonStriker);
  const chartData = innings.overSummaries.map((o) => ({ over: `O${o.over}`, runs: o.runs, wickets: o.wickets }));

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <div className="rounded-md border border-line bg-bg-secondary p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Total</p>
          <p className="num font-display mt-1 text-2xl font-bold text-ink-primary">{innings.runs}/{innings.wickets}</p>
          <p className="num text-xs text-ink-secondary">{innings.overs} overs</p>
        </div>
        <div className="rounded-md border border-line bg-bg-secondary p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Run Rate</p>
          <p className="num font-display mt-1 text-2xl font-bold text-accent-lime">{innings.runRate.toFixed(2)}</p>
          <p className="text-xs text-ink-secondary">runs / over</p>
        </div>
        <div className="rounded-md border border-line bg-bg-secondary p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Boundaries</p>
          <p className="num font-display mt-1 text-2xl font-bold text-accent-cyan">{innings.fours} / {innings.sixes}</p>
          <p className="text-xs text-ink-secondary">fours / sixes</p>
        </div>
        <div className="rounded-md border border-line bg-bg-secondary p-3">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Extras</p>
          <p className="num font-display mt-1 text-2xl font-bold text-ink-primary">{innings.extras}</p>
          <p className="text-xs text-ink-secondary">wides, NB, byes</p>
        </div>
      </div>

      {chartData.length > 0 ? (
        <div className="rounded-md border border-line bg-bg-secondary/70 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">Runs Per Over — {innings.battingTeam}</h4>
            <span className="text-[11px] text-ink-muted">Live updated</span>
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 4, right: 6, left: -24, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1E293B" vertical={false} />
                <XAxis dataKey="over" tick={{ fill: "#8995A8", fontSize: 11 }} axisLine={{ stroke: "#1E293B" }} tickLine={false} />
                <YAxis tick={{ fill: "#8995A8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <Tooltip cursor={{ fill: "rgba(56,217,245,0.08)" }} contentStyle={{ backgroundColor: "#141D2B", border: "1px solid #2C3B52", borderRadius: "6px", fontSize: "12px", color: "#F4F7FB" }} />
                <Bar dataKey="runs" name="Runs" fill="#C7F464" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      ) : null}

      <div className="overflow-hidden rounded-md border border-line bg-bg-secondary/70">
        <div className="border-b border-line px-4 py-2.5"><h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">Batting — {innings.battingTeam}</h4></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[480px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-ink-muted">
              <tr><th className="px-4 py-2.5 font-semibold">Batter</th><th className="px-3 py-2.5 text-right font-semibold">R</th><th className="px-3 py-2.5 text-right font-semibold">B</th><th className="px-3 py-2.5 text-right font-semibold">4s</th><th className="px-3 py-2.5 text-right font-semibold">6s</th><th className="px-4 py-2.5 text-right font-semibold">SR</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {playedBatters.map((b) => (
                <tr key={b.name} className="hover:bg-bg-elevated/40">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <span className={cn("font-semibold", b.isStriker || b.isNonStriker ? "text-accent-lime" : "text-ink-primary")}>{b.name}{b.isStriker ? "*" : ""}</span>
                      {b.isStriker || b.isNonStriker ? <span className="rounded bg-accent-lime/15 px-1.5 py-0.5 text-[9px] font-bold uppercase text-accent-lime">Batting</span> : null}
                    </div>
                    <p className="mt-0.5 text-[11px] text-ink-muted">{b.isOut ? b.dismissal || "out" : "not out"}</p>
                  </td>
                  <td className="num px-3 py-2.5 text-right font-bold text-ink-primary">{b.runs}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{b.balls}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{b.fours}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{b.sixes}</td>
                  <td className="num px-4 py-2.5 text-right text-accent-cyan">{b.strikeRate.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-line bg-bg-secondary/70">
        <div className="border-b border-line px-4 py-2.5"><h4 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">Bowling — {innings.bowlingTeam}</h4></div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-left text-xs">
            <thead className="border-b border-line text-[10px] uppercase tracking-wider text-ink-muted">
              <tr><th className="px-4 py-2.5 font-semibold">Bowler</th><th className="px-3 py-2.5 text-right font-semibold">O</th><th className="px-3 py-2.5 text-right font-semibold">M</th><th className="px-3 py-2.5 text-right font-semibold">R</th><th className="px-3 py-2.5 text-right font-semibold">W</th><th className="px-4 py-2.5 text-right font-semibold">ECON</th></tr>
            </thead>
            <tbody className="divide-y divide-line">
              {innings.bowlers.map((bw) => (
                <tr key={bw.name} className="hover:bg-bg-elevated/40">
                  <td className="px-4 py-2.5 font-semibold text-ink-primary">{bw.name}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{bw.overs}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{bw.maidens}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{bw.runs}</td>
                  <td className="num px-3 py-2.5 text-right font-bold text-accent-lime">{bw.wickets}</td>
                  <td className="num px-4 py-2.5 text-right text-accent-cyan">{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function Scorecard({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const hasSecond = Boolean(scoreboard.secondInnings);
  const [selected, setSelected] = useState<1 | 2>(hasSecond ? 2 : 1);
  const active = selected === 2 && scoreboard.secondInnings ? scoreboard.secondInnings : scoreboard.firstInnings ?? scoreboard.activeInnings;
  return (
    <div className="space-y-4">
      {hasSecond ? (
        <div className="inline-flex rounded-md border border-line bg-bg-secondary p-1">
          <button onClick={() => setSelected(1)} className={cn("rounded px-3 py-1.5 text-xs font-semibold transition", selected === 1 ? "bg-accent-lime text-bg" : "text-ink-secondary hover:text-ink-primary")}>{scoreboard.firstInnings?.battingTeam} Innings</button>
          <button onClick={() => setSelected(2)} className={cn("rounded px-3 py-1.5 text-xs font-semibold transition", selected === 2 ? "bg-accent-lime text-bg" : "text-ink-secondary hover:text-ink-primary")}>{scoreboard.secondInnings?.battingTeam} Innings</button>
        </div>
      ) : null}
      <InningsTables innings={active} />
    </div>
  );
}
