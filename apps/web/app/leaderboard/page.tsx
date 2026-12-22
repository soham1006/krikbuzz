"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, Trophy } from "lucide-react";
import { DEMO_MATCH_ID, type LeaderboardEntry } from "@krikbuzz/shared";
import { LeaderboardWidget } from "@/components/match/LeaderboardWidget";
import { SimulationBadge, SimulationNotice } from "@/components/match/SimulationBadge";
import { Card } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { api } from "@/lib/api";

export default function LeaderboardPage() {
  const { user } = useAuth();
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await api.getLeaderboard(DEMO_MATCH_ID);
      setEntries(res.leaderboard);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadLeaderboard();
  }, [loadLeaderboard]);

  useMatchSocket({
    matchId: DEMO_MATCH_ID,
    enabled: true,
    onPredictionsScored: useCallback(() => {
      void loadLeaderboard();
    }, [loadLeaderboard]),
  });

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="flex items-center gap-2 font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
              <Trophy className="h-6 w-6 text-accent-lime" aria-hidden="true" />
              Fan Leaderboard
            </h1>
            <SimulationBadge label="SIMULATED" />
          </div>
          <p className="mt-1 text-sm text-ink-secondary">
            Standings across all overs of the India vs Australia demo simulation.
          </p>
          <SimulationNotice className="mt-1" />
        </div>
        <Link
          href="/predictions"
          className="inline-flex h-9 items-center gap-1.5 rounded-md bg-accent-lime px-4 text-xs font-bold text-bg transition hover:bg-[#d5ff78]"
        >
          <span>Predict Next Over</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      {entries.length >= 3 ? (
        <div className="grid gap-3 sm:grid-cols-3">
          {entries.slice(0, 3).map((e) => (
            <Card key={e.userId} className="p-4">
              <div className="flex items-center justify-between text-xs text-ink-muted">
                <span className="font-bold uppercase tracking-wider text-accent-lime">Rank #{e.rank}</span>
                <span className="num">{e.accuracy}% accuracy</span>
              </div>
              <p className="mt-2 truncate text-base font-bold text-ink-primary">{e.name}</p>
              <p className="num mt-1 font-display text-3xl font-extrabold text-accent-cyan">
                {e.totalPoints} <span className="text-xs font-sans font-normal text-ink-secondary">pts</span>
              </p>
            </Card>
          ))}
        </div>
      ) : null}

      <LeaderboardWidget entries={entries} loading={loading} currentUserId={user?.id} />
    </div>
  );
}
