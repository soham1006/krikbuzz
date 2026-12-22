"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Target } from "lucide-react";
import {
  DEMO_MATCH_ID,
  type MatchDTO,
  type MatchScoreboard,
  type PredictionDTO,
} from "@krikbuzz/shared";
import { Card, Skeleton } from "@/components/ui/primitives";
import { PredictionsPanel } from "@/components/match/PredictionsPanel";
import { SimulationBadge, SimulationNotice } from "@/components/match/SimulationBadge";
import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { useToast } from "@/hooks/useToast";
import { api } from "@/lib/api";

export default function PredictionsPage() {
  const { user } = useAuth();
  const { toast } = useToast();
  const [match, setMatch] = useState<MatchDTO | null>(null);
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [predictions, setPredictions] = useState<PredictionDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .getMatch(DEMO_MATCH_ID)
      .then((res) => {
        setMatch(res.match);
        setScoreboard(res.match.scoreboard);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!user) {
      setPredictions([]);
      return;
    }
    void api
      .getMyPredictions(DEMO_MATCH_ID)
      .then((r) => setPredictions(r.predictions))
      .catch(() => {});
  }, [user]);

  useMatchSocket({
    matchId: DEMO_MATCH_ID,
    initialLastSeq: match?.lastSeq ?? 0,
    enabled: Boolean(match),
    onScoreboard: useCallback((sb: MatchScoreboard) => setScoreboard(sb), []),
    onPredictionsScored: useCallback(
      (evt: { innings: number; over: number; totalRuns: number; actualBucket: string; scoredCount: number }) => {
        if (user) {
          void api
            .getMyPredictions(DEMO_MATCH_ID)
            .then((r) => setPredictions(r.predictions))
            .catch(() => {});
        }
        toast({
          kind: "event",
          title: `Over ${evt.over} scored (${evt.actualBucket})`,
          description: `${evt.totalRuns} total runs scored in Over ${evt.over}.`,
        });
      },
      [toast, user]
    ),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="flex items-center gap-2 font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
            <Target className="h-6 w-6 text-accent-lime" aria-hidden="true" />
            Over Predictions
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Lock your run-bucket call before each over begins. Exact match = 10 pts, adjacent = 3 pts.
          </p>
        </div>
        <Link
          href="/matches/demo"
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line-strong bg-bg-card px-3 text-xs font-semibold text-ink-primary transition hover:bg-bg-elevated"
        >
          <span>Open Match Centre</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {loading || !scoreboard ? (
        <Skeleton className="h-72 w-full" />
      ) : (
        <div className="space-y-6">
          <Card className="flex flex-wrap items-center justify-between gap-4 border-accent-amber/25 p-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <SimulationBadge />
                <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">Demo Fixture</span>
              </div>
              <p className="font-display text-xl font-bold text-ink-primary">
                {match?.title} • {scoreboard.battingTeam} {scoreboard.runs}/{scoreboard.wickets} ({scoreboard.overs} ov)
              </p>
              <SimulationNotice />
            </div>
            <p className="text-xs text-accent-cyan">{scoreboard.statusText}</p>
          </Card>

          <PredictionsPanel
            matchId={DEMO_MATCH_ID}
            scoreboard={scoreboard}
            predictions={predictions}
            isSimulated={match?.isSimulated ?? true}
            onSubmitted={(p) => setPredictions((prev) => [p, ...prev])}
          />
        </div>
      )}
    </div>
  );
}
