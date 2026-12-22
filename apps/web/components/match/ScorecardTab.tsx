"use client";

import React, { useState } from "react";
import type { InningsSummary, MatchScoreboard } from "@krikbuzz/shared";
import { Card } from "@/components/ui/primitives";
import { MatchChart } from "@/components/match/MatchChart";
import { cn } from "@/lib/utils";

function InningsCard({ summary }: { summary: InningsSummary }) {
  const playedBatters = summary.batters.filter(
    (b) => b.balls > 0 || b.runs > 0 || b.isOut || b.isStriker || b.isNonStriker
  );
  const yetToBat = summary.batters.filter(
    (b) => b.balls === 0 && b.runs === 0 && !b.isOut && !b.isStriker && !b.isNonStriker
  );

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg-secondary/70 px-4 py-3">
          <div>
            <h3 className="font-display text-lg font-bold tracking-wide text-ink-primary">
              {summary.battingTeam} Innings {summary.displayInnings}
            </h3>
            <p className="text-xs text-ink-secondary">
              Extras: {summary.extras} • Boundaries: {summary.fours}x4, {summary.sixes}x6
            </p>
          </div>
          <div className="num text-right">
            <span className="font-display text-2xl font-extrabold text-accent-lime">
              {summary.runs}/{summary.wickets}
            </span>
            <span className="ml-2 text-xs font-semibold text-ink-secondary">
              ({summary.overs} ov • RR {summary.runRate.toFixed(2)})
            </span>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              {summary.battingTeam} batting scorecard
            </caption>
            <thead className="border-b border-line bg-bg-secondary/40 text-[11px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Batter</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">R</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">B</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">4s</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">6s</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">SR</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {playedBatters.map((b) => (
                <tr
                  key={b.name}
                  className={cn(
                    "transition-colors",
                    b.isStriker ? "bg-accent-lime/8" : "hover:bg-bg-secondary/40"
                  )}
                >
                  <td className="px-4 py-2.5">
                    <div className="font-medium text-ink-primary">
                      {b.name}
                      {b.isStriker ? <span className="ml-1 text-accent-lime">*</span> : null}
                      {b.isNonStriker ? (
                        <span className="ml-1.5 text-[10px] uppercase text-ink-muted">Crease</span>
                      ) : null}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {b.isOut ? b.dismissal : "not out"}
                    </div>
                  </td>
                  <td className="num px-3 py-2.5 text-right font-bold text-ink-primary">{b.runs}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{b.balls}</td>
                  <td className="num px-3 py-2.5 text-right text-accent-cyan">{b.fours}</td>
                  <td className="num px-3 py-2.5 text-right text-accent-lime">{b.sixes}</td>
                  <td className="num px-4 py-2.5 text-right text-ink-secondary">{b.strikeRate.toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {yetToBat.length > 0 ? (
          <div className="border-t border-line bg-bg-secondary/40 px-4 py-2.5 text-xs text-ink-secondary">
            <span className="font-semibold text-ink-muted">Yet to bat: </span>
            {yetToBat.map((b) => b.name).join(", ")}
          </div>
        ) : null}
      </Card>

      <Card className="overflow-hidden">
        <div className="border-b border-line bg-bg-secondary/70 px-4 py-2.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-secondary">
            {summary.bowlingTeam} Bowling
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <caption className="sr-only">
              {summary.bowlingTeam} bowling figures
            </caption>
            <thead className="border-b border-line bg-bg-secondary/40 text-[11px] uppercase tracking-wider text-ink-muted">
              <tr>
                <th scope="col" className="px-4 py-2.5 font-semibold">Bowler</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">O</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">M</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">R</th>
                <th scope="col" className="px-3 py-2.5 text-right font-semibold">W</th>
                <th scope="col" className="px-4 py-2.5 text-right font-semibold">ECON</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {summary.bowlers.map((bw) => (
                <tr key={bw.name} className="hover:bg-bg-secondary/40">
                  <td className="px-4 py-2.5 font-medium text-ink-primary">{bw.name}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{bw.overs}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-secondary">{bw.maidens}</td>
                  <td className="num px-3 py-2.5 text-right text-ink-primary">{bw.runs}</td>
                  <td className="num px-3 py-2.5 text-right font-bold text-accent-cyan">{bw.wickets}</td>
                  <td className="num px-4 py-2.5 text-right text-ink-secondary">{bw.economy.toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card className="p-4">
        <h3 className="mb-3 text-xs font-semibold uppercase tracking-wider text-ink-secondary">
          Over-by-Over Run Progression
        </h3>
        <MatchChart overs={summary.overSummaries} />
      </Card>
    </div>
  );
}

export function ScorecardTab({ scoreboard }: { scoreboard: MatchScoreboard }) {
  const hasSecond = Boolean(scoreboard.secondInnings);
  const [selectedInnings, setSelectedInnings] = useState<1 | 2>(hasSecond ? 2 : 1);

  const activeSummary =
    selectedInnings === 2 && scoreboard.secondInnings
      ? scoreboard.secondInnings
      : scoreboard.firstInnings ?? scoreboard.activeInnings;

  return (
    <div className="space-y-4">
      {hasSecond ? (
        <div className="inline-flex rounded-md border border-line-strong bg-bg-secondary p-1">
          <button
            type="button"
            onClick={() => setSelectedInnings(1)}
            className={cn(
              "rounded px-3 py-1.5 text-xs font-semibold transition",
              selectedInnings === 1
                ? "bg-bg-card text-accent-lime"
                : "text-ink-secondary hover:text-ink-primary"
            )}
          >
            {scoreboard.firstInnings?.battingTeam} (1st Inn)
          </button>
          <button
            type="button"
            onClick={() => setSelectedInnings(2)}
            className={cn(
              "rounded px-3 py-1.5 text-xs font-semibold transition",
              selectedInnings === 2
                ? "bg-bg-card text-accent-lime"
                : "text-ink-secondary hover:text-ink-primary"
            )}
          >
            {scoreboard.secondInnings?.battingTeam} (2nd Inn)
          </button>
        </div>
      ) : null}

      <InningsCard summary={activeSummary} />
    </div>
  );
}
