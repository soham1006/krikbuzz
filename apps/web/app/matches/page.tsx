"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, MapPin, Radio } from "lucide-react";
import type { MatchDTO } from "@krikbuzz/shared";
import { Badge, Card, EmptyState, LiveDot, Skeleton } from "@/components/ui/primitives";
import { TeamBadge } from "@/components/match/TeamBadge";
import { api } from "@/lib/api";

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void api
      .getMatches()
      .then((res) => setMatches(res.matches))
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
            Live Matches
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Real-time fixtures backed by the Krikbuzz Live scoring engine.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
        </div>
      ) : matches.length === 0 ? (
        <EmptyState
          icon={<Radio className="h-5 w-5" aria-hidden="true" />}
          title="No matches found"
          description="Ensure the backend API is running to view live match feeds."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {matches.map((m) => (
            <Card key={m.id} className="overflow-hidden p-5">
              <div className="flex items-center justify-between gap-2">
                <Badge variant="live">
                  <LiveDot />
                  <span>{m.status === "completed" ? "COMPLETED" : "LIVE"}</span>
                </Badge>
                <span className="text-xs text-ink-muted">{m.series}</span>
              </div>

              <div className="mt-4 flex items-center justify-between gap-4">
                <div className="space-y-2.5">
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      shortName={m.teamAShort}
                      color={m.teamAColor}
                      size="sm"
                      batting={m.scoreboard.battingTeam === m.teamAShort}
                    />
                    <span className="text-sm font-semibold text-ink-primary">{m.teamA}</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <TeamBadge
                      shortName={m.teamBShort}
                      color={m.teamBColor}
                      size="sm"
                      batting={m.scoreboard.battingTeam === m.teamBShort}
                    />
                    <span className="text-sm font-semibold text-ink-primary">{m.teamB}</span>
                  </div>
                </div>

                <div className="num text-right">
                  <p className="font-display text-3xl font-extrabold text-accent-lime">
                    {m.scoreboard.battingTeam} {m.scoreboard.runs}/{m.scoreboard.wickets}
                  </p>
                  <p className="text-xs text-ink-secondary">
                    {m.scoreboard.overs} overs • RR {m.scoreboard.runRate.toFixed(2)}
                  </p>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
                  <MapPin className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
                  {m.venue}
                </span>
                <Link
                  href={`/matches/${m.id}`}
                  className="inline-flex h-8 items-center gap-1.5 rounded-md bg-accent-lime px-3 text-xs font-bold text-bg transition hover:bg-[#d5ff78]"
                >
                  <span>Open Match Centre</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
