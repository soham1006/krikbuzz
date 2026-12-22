"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, RefreshCw, ShieldAlert, Sparkles, Wifi, WifiOff } from "lucide-react";
import { SIMULATION_DISCLAIMER, type BallDTO, type MatchDTO, type MatchScoreboard } from "@krikbuzz/shared";
import { Badge, Card } from "@/components/ui/primitives";
import { AnimatedNumber } from "@/components/match/AnimatedNumber";
import { BallChip } from "@/components/match/BallChip";
import { LastUpdatedLabel, MatchStatusBadge, SimulationNotice, isMatchSimulated } from "@/components/match/SimulationBadge";
import { TeamBadge } from "@/components/match/TeamBadge";
import type { ConnectionStatus } from "@/hooks/useMatchSocket";
import { cn, formatIstDateTime } from "@/lib/utils";

export function ScoreboardHero({
  match,
  scoreboard,
  connectionStatus,
  flashEvent,
}: {
  match: MatchDTO;
  scoreboard: MatchScoreboard;
  connectionStatus: ConnectionStatus;
  flashEvent: { kind: "wicket" | "six" | "four"; ball: BallDTO } | null;
}) {
  const isTeamABatting = scoreboard.battingTeam === match.teamAShort;
  const battingColor = isTeamABatting ? match.teamAColor : match.teamBColor;
  const bowlingColor = isTeamABatting ? match.teamBColor : match.teamAColor;

  const isSim = isMatchSimulated(match);
  const hasBallByBall = match.hasBallByBall ?? isSim;
  const providerScores = match.providerScores ?? [];
  const connMeta = {
    live: { label: "WS CONNECTED", icon: Wifi, badge: "cyan" as const },
    connecting: { label: "CONNECTING", icon: RefreshCw, badge: "cyan" as const },
    reconnecting: { label: "RECONNECTING", icon: RefreshCw, badge: "amber" as const },
    disconnected: { label: "OFFLINE", icon: WifiOff, badge: "wicket" as const },
  }[connectionStatus];
  const ConnIcon = connMeta.icon;

  return (
    <Card
      className={cn(
        "relative overflow-hidden border transition-colors duration-300",
        flashEvent?.kind === "wicket"
          ? "border-accent-wicket/70 shadow-[0_0_32px_-8px_rgba(255,77,94,0.45)]"
          : flashEvent?.kind === "six"
            ? "border-accent-lime/70 shadow-[0_0_32px_-8px_rgba(199,244,100,0.35)]"
            : flashEvent?.kind === "four"
              ? "border-accent-cyan/70 shadow-[0_0_28px_-8px_rgba(56,217,245,0.3)]"
              : "border-line"
      )}
    >
      <AnimatePresence>
        {flashEvent ? (
          <motion.div
            key={`flash-${flashEvent.ball.seq}`}
            initial={{ opacity: 0, y: -12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className={cn(
              "flex items-center justify-between gap-3 border-b px-4 py-2 text-xs font-bold tracking-wider uppercase",
              flashEvent.kind === "wicket"
                ? "border-accent-wicket/40 bg-accent-wicket/20 text-accent-wicket"
                : flashEvent.kind === "six"
                  ? "border-accent-lime/40 bg-accent-lime/15 text-accent-lime"
                  : "border-accent-cyan/40 bg-accent-cyan/15 text-accent-cyan"
            )}
          >
            <span className="flex items-center gap-2">
              {flashEvent.kind === "wicket" ? (
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Sparkles className="h-4 w-4" aria-hidden="true" />
              )}
              {flashEvent.kind === "wicket"
                ? `WICKET! ${flashEvent.ball.dismissedBatter ?? flashEvent.ball.batter} (${flashEvent.ball.wicketType ?? "out"})`
                : flashEvent.kind === "six"
                  ? `MAXIMUM! ${flashEvent.ball.batter} hits a 6 off ${flashEvent.ball.bowler}`
                  : `BOUNDARY! ${flashEvent.ball.batter} cracks a 4 off ${flashEvent.ball.bowler}`}
            </span>
            <span className="num font-mono">SEQ #{flashEvent.ball.seq}</span>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <div className="p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
          <div className="flex flex-wrap items-center gap-2">
            <MatchStatusBadge match={match} status={scoreboard.status} />
            <span className="text-xs font-medium text-ink-secondary">{match.series}</span>
            <span className="hidden items-center gap-1 text-xs text-ink-muted sm:inline-flex">
              <MapPin className="h-3 w-3" aria-hidden="true" />
              {match.venue}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {!isSim ? (
              <LastUpdatedLabel iso={match.lastSyncedAt} delayed={match.isDataDelayed} />
            ) : null}
            <Badge variant={connMeta.badge}>
              <ConnIcon
                className={cn(
                  "h-3 w-3",
                  connectionStatus === "connecting" || connectionStatus === "reconnecting" ? "animate-spin" : ""
                )}
                aria-hidden="true"
              />
              <span>{connMeta.label}</span>
            </Badge>
            {hasBallByBall ? (
              <span className="num rounded border border-line-strong bg-bg-secondary px-2 py-0.5 font-mono text-[11px] text-ink-secondary">
                SEQ #{scoreboard.lastSeq}
              </span>
            ) : null}
          </div>
        </div>

        <div className="mt-4 grid gap-6 lg:grid-cols-[1.25fr_1fr]">
          <div>
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <TeamBadge shortName={scoreboard.battingTeam} color={battingColor} size="lg" batting />
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="font-display text-2xl font-extrabold tracking-wide text-ink-primary sm:text-3xl">
                      {scoreboard.battingTeam}
                    </h1>
                    <span className="rounded bg-bg-elevated px-2 py-0.5 text-[11px] font-semibold text-ink-secondary">
                      INN {scoreboard.displayInnings}
                    </span>
                  </div>
                  <p className="text-xs text-ink-secondary">
                    vs {scoreboard.bowlingTeam} • {match.format} ({scoreboard.maxOvers} overs)
                  </p>
                </div>
              </div>

              <div className="text-right">
                <div className="font-display text-4xl font-extrabold tracking-tight text-ink-primary sm:text-5xl">
                  <AnimatedNumber value={scoreboard.runs} className="text-accent-lime" />
                  <span className="mx-0.5 text-ink-muted">/</span>
                  <AnimatedNumber value={scoreboard.wickets} />
                </div>
                <div className="num mt-0.5 flex items-center justify-end gap-3 text-xs font-semibold text-ink-secondary">
                  <span>{scoreboard.overs} OVERS</span>
                  <span className="text-accent-cyan">RR {scoreboard.runRate.toFixed(2)}</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-md border border-accent-amber/25 bg-accent-amber/5 px-3.5 py-2.5 text-xs">
              <div className="space-y-1">
                <span className="font-medium text-ink-primary">{scoreboard.statusText}</span>
                {isSim ? (
                  <SimulationNotice text={match.simulationNotice ?? SIMULATION_DISCLAIMER} />
                ) : null}
              </div>
              <div className="num flex flex-wrap items-center gap-3 text-ink-secondary">
                {scoreboard.firstInnings && scoreboard.displayInnings === 2 ? (
                  <span>
                    1st Inn: <strong className="text-ink-primary">{scoreboard.firstInnings.battingTeam} {scoreboard.firstInnings.runs}/{scoreboard.firstInnings.wickets}</strong>
                  </span>
                ) : null}
                {scoreboard.target !== null ? (
                  <span className="text-accent-cyan">
                    Target <strong>{scoreboard.target}</strong>
                    {scoreboard.requiredRunRate !== null ? ` • RRR ${scoreboard.requiredRunRate.toFixed(2)}` : ""}
                  </span>
                ) : null}
                <span>
                  P&apos;ship <strong className="text-ink-primary">{scoreboard.partnership.runs}</strong> ({scoreboard.partnership.balls})
                </span>
              </div>
            </div>

            {hasBallByBall ? (
              <div className="mt-4 flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  This Over
                </span>
                {scoreboard.currentOverBalls.length === 0 ? (
                  <span className="text-xs text-ink-muted">Waiting for first delivery...</span>
                ) : (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {scoreboard.currentOverBalls.map((b) => (
                      <BallChip key={`cur-${b.seq}`} ball={b} />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 rounded-md border border-line bg-bg-secondary/60 px-3 py-2 text-xs text-ink-secondary">
                Scoreboard-level international updates (detailed ball-by-ball unavailable on free plan).
              </div>
            )}
          </div>

          {hasBallByBall ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
              <div className="rounded-md border border-line bg-bg-secondary/75 p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <span>At the Crease</span>
                  <span>R (B) • 4s/6s • SR</span>
                </div>
                <div className="space-y-2">
                  {[scoreboard.currentStriker, scoreboard.currentNonStriker]
                    .filter(Boolean)
                    .map((batter, idx) =>
                      batter ? (
                        <div key={batter.name} className="flex items-center justify-between gap-2 text-sm">
                          <div className="flex min-w-0 items-center gap-2">
                            <span
                              className={cn(
                                "h-2 w-2 shrink-0 rounded-full",
                                idx === 0 ? "bg-accent-lime" : "bg-line-strong"
                              )}
                            />
                            <span className={cn("truncate font-medium", idx === 0 ? "text-ink-primary" : "text-ink-secondary")}>
                              {batter.name}
                              {idx === 0 ? <span className="ml-1 text-accent-lime">*</span> : null}
                            </span>
                          </div>
                          <div className="num shrink-0 font-mono text-xs text-ink-secondary">
                            <strong className="text-sm text-ink-primary">{batter.runs}</strong> ({batter.balls})
                            <span className="ml-2 hidden text-ink-muted sm:inline">
                              {batter.fours}/{batter.sixes} • {batter.strikeRate}
                            </span>
                          </div>
                        </div>
                      ) : null
                    )}
                </div>
              </div>

              <div className="rounded-md border border-line bg-bg-secondary/75 p-3">
                <div className="mb-2 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <span>Current Bowler</span>
                  <span>O-M-R-W • ECON</span>
                </div>
                {scoreboard.currentBowler ? (
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <div className="flex min-w-0 items-center gap-2">
                      <TeamBadge shortName={scoreboard.bowlingTeam} color={bowlingColor} size="sm" />
                      <span className="truncate font-medium text-ink-primary">{scoreboard.currentBowler.name}</span>
                    </div>
                    <div className="num shrink-0 font-mono text-xs text-ink-secondary">
                      <strong className="text-sm text-accent-cyan">
                        {scoreboard.currentBowler.wickets}/{scoreboard.currentBowler.runs}
                      </strong>{" "}
                      ({scoreboard.currentBowler.overs})
                      <span className="ml-2 text-ink-muted">EC {scoreboard.currentBowler.economy.toFixed(2)}</span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-ink-muted">Waiting for bowler assignment...</p>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-md border border-line bg-bg-secondary/75 p-3.5">
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <span>Innings Summary</span>
                <span>R/W (OV)</span>
              </div>
              {providerScores.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  {scoreboard.status === "upcoming"
                    ? "Fixture has not started yet. Scores will appear once Cricket Data API reports play."
                    : "No innings totals reported by Cricket Data API yet."}
                </p>
              ) : (
                <div className="space-y-2">
                  {providerScores.map((s, idx) => (
                    <div key={`${s.inning}-${idx}`} className="flex items-center justify-between gap-2 text-xs">
                      <span className="truncate font-medium text-ink-primary">{s.inning}</span>
                      <span className="num shrink-0 font-mono text-ink-secondary">
                        <strong className="text-sm text-accent-lime">
                          {s.runs}/{s.wickets}
                        </strong>{" "}
                        ({s.overs})
                      </span>
                    </div>
                  ))}
                </div>
              )}
              {match.startTimeUtc ? (
                <p className="mt-3 border-t border-line pt-2 text-[11px] text-ink-muted">
                  Start: {formatIstDateTime(match.startTimeUtc)}
                </p>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </Card>
  );
}
