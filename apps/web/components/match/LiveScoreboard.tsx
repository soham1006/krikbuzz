"use client";

import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Activity, AlertCircle, Wifi, WifiOff } from "lucide-react";
import type { BallDTO, MatchDTO, MatchScoreboard } from "@krikbuzz/shared";
import { Badge, LiveDot } from "@/components/ui/primitives";
import { BallChip } from "@/components/match/BallChip";
import type { ConnectionStatus } from "@/hooks/useMatchSocket";
import { cn } from "@/lib/utils";

interface FlashEvent { seq: number; label: string; sublabel: string; tone: "wicket" | "six" | "four"; }

export function LiveScoreboard({
  match,
  scoreboard,
  connectionStatus,
  lastEventBall,
}: {
  match: MatchDTO;
  scoreboard: MatchScoreboard;
  connectionStatus: ConnectionStatus;
  lastEventBall: BallDTO | null;
}) {
  const [flash, setFlash] = useState<FlashEvent | null>(null);

  useEffect(() => {
    if (!lastEventBall) return;
    let nextFlash: FlashEvent | null = null;
    if (lastEventBall.isWicket) {
      nextFlash = { seq: lastEventBall.seq, label: "WICKET!", sublabel: `${lastEventBall.batter} — ${lastEventBall.wicketType || "out"} b ${lastEventBall.bowler}`, tone: "wicket" };
    } else if (lastEventBall.runs === 6) {
      nextFlash = { seq: lastEventBall.seq, label: "SIX!", sublabel: `${lastEventBall.batter} clears the rope off ${lastEventBall.bowler}`, tone: "six" };
    } else if (lastEventBall.runs === 4) {
      nextFlash = { seq: lastEventBall.seq, label: "FOUR!", sublabel: `${lastEventBall.batter} finds the boundary`, tone: "four" };
    }
    if (!nextFlash) return;
    setFlash(nextFlash);
    const t = setTimeout(() => setFlash(null), 2600);
    return () => clearTimeout(t);
  }, [lastEventBall]);

  const battingColor = scoreboard.battingTeam === match.teamAShort ? match.teamAColor : match.teamBColor;

  return (
    <div className="relative overflow-hidden rounded-md border border-line bg-bg-card shadow-card">
      <div
        className="h-[3px] w-full"
        style={{
          background:
            flash?.tone === "wicket" ? "#FF4D5E" : flash?.tone === "six" ? "#C7F464" : flash?.tone === "four" ? "#38D9F5" : `linear-gradient(90deg, ${battingColor} 0%, rgba(199,244,100,0.45) 55%, transparent 100%)`,
        }}
      />

      <AnimatePresence>
        {flash ? (
          <motion.div
            key={`flash-${flash.seq}`}
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}
            className="pointer-events-none absolute inset-0 z-10"
            style={{
              background:
                flash.tone === "wicket"
                  ? "radial-gradient(circle at 85% 30%, rgba(255,77,94,0.22), transparent 60%)"
                  : flash.tone === "six"
                  ? "radial-gradient(circle at 85% 30%, rgba(199,244,100,0.18), transparent 60%)"
                  : "radial-gradient(circle at 85% 30%, rgba(56,217,245,0.16), transparent 60%)",
            }}
          />
        ) : null}
      </AnimatePresence>

      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-bg-secondary/70 px-4 py-2.5 sm:px-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <Badge variant="live"><LiveDot /><span>{scoreboard.status === "completed" ? "Final" : "Live"}</span></Badge>
          <span className="text-xs font-medium text-ink-secondary">{match.series}</span>
          <span className="hidden text-xs text-ink-muted sm:inline">• {match.venue}</span>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn("inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-medium", connectionStatus === "live" ? "border-accent-lime/30 bg-accent-lime/10 text-accent-lime" : connectionStatus === "reconnecting" || connectionStatus === "connecting" ? "border-accent-amber/35 bg-accent-amber/10 text-accent-amber" : "border-accent-wicket/35 bg-accent-wicket/10 text-accent-wicket")}>
            {connectionStatus === "live" ? <Wifi className="h-3 w-3" /> : connectionStatus === "reconnecting" || connectionStatus === "connecting" ? <Activity className="h-3 w-3 animate-pulse" /> : <WifiOff className="h-3 w-3" />}
            <span className="capitalize">{connectionStatus}</span>
          </span>
          <span className="num rounded border border-line bg-bg-card px-2 py-0.5 text-[11px] text-ink-muted">SEQ #{scoreboard.lastSeq}</span>
        </div>
      </div>

      <div className="relative z-20 px-4 py-5 sm:px-6 sm:py-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-md border text-xs font-extrabold tracking-wider text-bg" style={{ backgroundColor: battingColor, borderColor: battingColor }}>
                {scoreboard.battingTeam}
              </span>
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-widest text-ink-muted">
                  {scoreboard.displayInnings === 1 ? "1st Innings" : "2nd Innings"} • {match.format}
                </p>
                <p className="text-sm font-semibold text-ink-primary">
                  {scoreboard.battingTeam === match.teamAShort ? match.teamA : match.teamB} vs <span className="text-ink-secondary">{scoreboard.bowlingTeam === match.teamAShort ? match.teamA : match.teamB}</span>
                </p>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-baseline gap-4">
              <div className="flex items-baseline gap-1 font-display leading-none">
                <AnimatePresence mode="popLayout" initial={false}>
                  <motion.span
                    key={`${scoreboard.innings}-${scoreboard.runs}-${scoreboard.wickets}`}
                    initial={{ y: -14, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 14, opacity: 0 }} transition={{ duration: 0.22, ease: "easeOut" }}
                    className="num text-6xl font-extrabold tracking-tight text-ink-primary sm:text-7xl"
                  >
                    {scoreboard.runs}/{scoreboard.wickets}
                  </motion.span>
                </AnimatePresence>
              </div>
              <div className="flex flex-col justify-end gap-1 pb-1">
                <span className="num font-display text-2xl font-bold leading-none text-accent-lime sm:text-3xl">
                  {scoreboard.overs} <span className="text-sm font-semibold uppercase tracking-wider text-ink-secondary">OVERS</span>
                </span>
                <div className="flex flex-wrap items-center gap-3 text-xs text-ink-secondary">
                  <span>RR <strong className="num text-ink-primary">{scoreboard.runRate.toFixed(2)}</strong></span>
                  {scoreboard.target !== null ? (<><span className="text-line-strong">•</span><span>TARGET <strong className="num text-accent-cyan">{scoreboard.target}</strong></span></>) : null}
                  {scoreboard.requiredRunRate !== null ? (<><span className="text-line-strong">•</span><span>RRR <strong className="num text-accent-amber">{scoreboard.requiredRunRate.toFixed(2)}</strong></span></>) : null}
                </div>
              </div>
            </div>

            <p className="mt-2.5 flex items-center gap-2 text-xs font-medium text-ink-secondary">
              {scoreboard.firstInnings && scoreboard.displayInnings === 2 ? (
                <span className="num rounded bg-bg-elevated px-2 py-0.5 text-ink-primary">
                  {scoreboard.firstInnings.battingTeam} {scoreboard.firstInnings.runs}/{scoreboard.firstInnings.wickets} ({scoreboard.firstInnings.overs})
                </span>
              ) : null}
              <span>{scoreboard.statusText}</span>
            </p>
          </div>

          <div className="flex flex-col items-start gap-2 lg:items-end">
            <AnimatePresence mode="wait">
              {flash ? (
                <motion.div
                  key={`banner-${flash.seq}`}
                  initial={{ scale: 0.9, opacity: 0, y: 8 }} animate={{ scale: 1, opacity: 1, y: 0 }} exit={{ scale: 0.95, opacity: 0, y: -6 }} transition={{ duration: 0.22 }}
                  className={cn("flex items-center gap-3 rounded-md border px-4 py-2.5", flash.tone === "wicket" ? "border-accent-wicket bg-accent-wicket/20 text-white" : flash.tone === "six" ? "border-accent-lime bg-accent-lime/20 text-accent-lime" : "border-accent-cyan bg-accent-cyan/20 text-accent-cyan")}
                >
                  {flash.tone === "wicket" ? <AlertCircle className="h-5 w-5 text-accent-wicket" /> : null}
                  <div>
                    <p className="font-display text-2xl font-extrabold leading-none tracking-wide">{flash.label}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-ink-primary/90">{flash.sublabel}</p>
                  </div>
                </motion.div>
              ) : (
                <motion.div key="over-tracker" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="rounded-md border border-line bg-bg-secondary/90 px-3.5 py-2.5">
                  <div className="mb-1.5 flex items-center justify-between gap-4">
                    <span className="text-[10px] font-semibold uppercase tracking-widest text-ink-muted">This Over</span>
                    <span className="num text-[11px] font-semibold text-accent-lime">{scoreboard.currentOverBalls.reduce((s, b) => s + b.totalRuns, 0)} runs</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {scoreboard.currentOverBalls.length > 0 ? scoreboard.currentOverBalls.map((b) => <BallChip key={b.seq} ball={b} size="md" />) : <span className="text-xs text-ink-muted">Waiting for first ball</span>}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-line pt-4 sm:grid-cols-3">
          <div className="flex items-center justify-between rounded border border-accent-lime/25 bg-bg-secondary/70 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-accent-lime">On Strike *</p>
              <p className="truncate text-sm font-semibold text-ink-primary">{scoreboard.currentStriker?.name ?? "—"}</p>
            </div>
            <div className="text-right">
              <p className="num font-display text-2xl font-bold leading-none text-ink-primary">
                {scoreboard.currentStriker?.runs ?? 0}<span className="ml-1 font-sans text-xs font-medium text-ink-secondary">({scoreboard.currentStriker?.balls ?? 0})</span>
              </p>
              <p className="num mt-0.5 text-[10px] text-ink-muted">SR {scoreboard.currentStriker?.strikeRate.toFixed(1) ?? "0.0"}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded border border-line bg-bg-secondary/60 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">Non-Striker</p>
              <p className="truncate text-sm font-semibold text-ink-primary">{scoreboard.currentNonStriker?.name ?? "—"}</p>
            </div>
            <div className="text-right">
              <p className="num font-display text-2xl font-bold leading-none text-ink-primary">
                {scoreboard.currentNonStriker?.runs ?? 0}<span className="ml-1 font-sans text-xs font-medium text-ink-secondary">({scoreboard.currentNonStriker?.balls ?? 0})</span>
              </p>
              <p className="num mt-0.5 text-[10px] text-ink-muted">SR {scoreboard.currentNonStriker?.strikeRate.toFixed(1) ?? "0.0"}</p>
            </div>
          </div>

          <div className="flex items-center justify-between rounded border border-accent-cyan/25 bg-bg-secondary/70 px-3 py-2">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wider text-accent-cyan">Bowling</p>
              <p className="truncate text-sm font-semibold text-ink-primary">{scoreboard.currentBowler?.name ?? "—"}</p>
            </div>
            <div className="text-right">
              <p className="num font-display text-2xl font-bold leading-none text-ink-primary">
                {scoreboard.currentBowler?.wickets ?? 0}/{scoreboard.currentBowler?.runs ?? 0}<span className="ml-1 font-sans text-xs font-medium text-ink-secondary">({scoreboard.currentBowler?.overs ?? "0.0"})</span>
              </p>
              <p className="num mt-0.5 text-[10px] text-ink-muted">ECON {scoreboard.currentBowler?.economy.toFixed(2) ?? "0.00"}</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
