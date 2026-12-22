"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Archive, ArrowRight, Clock, Globe, MapPin, Radio, Trophy } from "lucide-react";
import {
  DEMO_MATCH_ID,
  SIMULATION_DISCLAIMER,
  categorizeMatches,
  type CricketProviderStatus,
  type MatchDTO,
} from "@krikbuzz/shared";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import {
  LastUpdatedLabel,
  MatchStatusBadge,
  SimulationNotice,
  isMatchSimulated,
} from "@/components/match/SimulationBadge";
import { TeamBadge } from "@/components/match/TeamBadge";
import { api } from "@/lib/api";
import { formatIstDateTime } from "@/lib/utils";

export default function MatchesPage() {
  const [matches, setMatches] = useState<MatchDTO[]>([]);
  const [providerStatus, setProviderStatus] = useState<CricketProviderStatus | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void Promise.all([api.getMatches(), api.getProviderStatus().catch(() => null)])
      .then(([mRes, pRes]) => {
        setMatches(mRes.matches);
        setProviderStatus(pRes);
      })
      .catch(() => setMatches([]))
      .finally(() => setLoading(false));
  }, []);

  const grouped = useMemo(() => categorizeMatches(matches), [matches]);

  const renderCard = (m: MatchDTO) => {
    const isSim = isMatchSimulated(m);
    const hasScore = isSim || (m.providerScores && m.providerScores.length > 0);
    return (
      <Card
        key={m.id}
        className={`overflow-hidden p-5 ${isSim ? "border-accent-amber/25" : "border-line-strong"}`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <MatchStatusBadge match={m} />
          <span className="truncate text-xs text-ink-muted">{m.series}</span>
        </div>
        {isSim ? (
          <SimulationNotice
            className="mt-2.5"
            text={m.simulationNotice ?? SIMULATION_DISCLAIMER}
          />
        ) : (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-ink-muted">
            {m.startTimeUtc ? (
              <span className="num inline-flex items-center gap-1">
                <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
                {formatIstDateTime(m.startTimeUtc)}
              </span>
            ) : null}
            {m.lastSyncedAt ? (
              <LastUpdatedLabel iso={m.lastSyncedAt} delayed={m.isDataDelayed} />
            ) : null}
          </div>
        )}

        <div className="mt-4 flex items-center justify-between gap-4">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <TeamBadge
                shortName={m.teamAShort}
                color={m.teamAColor}
                size="sm"
                batting={Boolean(hasScore && m.scoreboard.battingTeam === m.teamAShort)}
              />
              <span className="text-sm font-semibold text-ink-primary">{m.teamA}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <TeamBadge
                shortName={m.teamBShort}
                color={m.teamBColor}
                size="sm"
                batting={Boolean(hasScore && m.scoreboard.battingTeam === m.teamBShort)}
              />
              <span className="text-sm font-semibold text-ink-primary">{m.teamB}</span>
            </div>
          </div>

          <div className="num text-right">
            {hasScore && !isSim && m.providerScores ? (
              <div className="space-y-1">
                {m.providerScores.slice(0, 2).map((s, idx) => (
                  <p key={`${m.id}-s-${idx}`} className="text-xs text-ink-secondary">
                    <span className="mr-1.5 text-ink-muted">{s.inning.split(" ")[0]}</span>
                    <strong className="font-display text-xl text-accent-lime">
                      {s.runs}/{s.wickets}
                    </strong>{" "}
                    <span className="text-[11px]">({s.overs})</span>
                  </p>
                ))}
              </div>
            ) : hasScore ? (
              <>
                <p className="font-display text-3xl font-extrabold text-accent-lime">
                  {m.scoreboard.battingTeam} {m.scoreboard.runs}/{m.scoreboard.wickets}
                </p>
                <p className="text-xs text-ink-secondary">
                  {m.scoreboard.overs} overs • RR {m.scoreboard.runRate.toFixed(2)}
                </p>
              </>
            ) : (
              <p className="text-xs font-semibold text-accent-cyan">
                {m.format} • Upcoming
              </p>
            )}
          </div>
        </div>

        <p className="mt-3 text-xs text-ink-secondary">{m.statusText}</p>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
          <span className="inline-flex items-center gap-1.5 text-xs text-ink-secondary">
            <MapPin className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
            {m.venue && m.venue !== "TBD" ? m.venue : "Venue TBA"}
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
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-10 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-4">
        <div>
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
            Matches
          </h1>
          <p className="mt-1 text-sm text-ink-secondary">
            Verified international cricket fixtures (IST times) from Cricket Data API, separated from older archive results and the demo simulator.
          </p>
        </div>
        {providerStatus?.lastSuccessAt ? (
          <LastUpdatedLabel iso={providerStatus.lastSuccessAt} />
        ) : null}
      </div>

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Skeleton className="h-44 w-full" />
          <Skeleton className="h-44 w-full" />
        </div>
      ) : (
        <>
          <section className="space-y-4">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Radio className="h-5 w-5 text-accent-lime" aria-hidden="true" />
              Live International ({grouped.live.length})
            </h2>
            {grouped.live.length === 0 ? (
              <EmptyState
                icon={<Radio className="h-5 w-5" aria-hidden="true" />}
                title="No live international matches right now."
                description={
                  providerStatus && !providerStatus.configured
                    ? "Configure CRICKET_API_KEY in the backend .env to sync live international fixtures."
                    : "Upcoming fixtures and recent results appear below."
                }
              />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{grouped.live.map(renderCard)}</div>
            )}
          </section>

          <section className="space-y-4 border-t border-line pt-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Globe className="h-5 w-5 text-accent-cyan" aria-hidden="true" />
              Upcoming International Fixtures ({grouped.upcoming.length})
            </h2>
            {grouped.upcoming.length === 0 ? (
              <Card className="p-5 text-xs text-ink-secondary">
                No upcoming international fixtures currently scheduled in the feed.
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{grouped.upcoming.map(renderCard)}</div>
            )}
          </section>

          <section className="space-y-4 border-t border-line pt-6">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Trophy className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
              Recent Results — Last 48 Hours ({grouped.recentResults.length})
            </h2>
            {grouped.recentResults.length === 0 ? (
              <Card className="p-5 text-xs text-ink-secondary">
                No completed international results in the last 48 hours.
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{grouped.recentResults.map(renderCard)}</div>
            )}
          </section>

          {grouped.archiveResults.length > 0 ? (
            <section id="archive" className="space-y-4 border-t border-line pt-6">
              <div>
                <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-secondary">
                  <Archive className="h-5 w-5 text-ink-muted" aria-hidden="true" />
                  Archive — Older Completed Matches ({grouped.archiveResults.length})
                </h2>
                <p className="mt-1 text-xs text-ink-muted">
                  Completed or abandoned matches older than 48 hours. Never promoted to the homepage featured slot.
                </p>
              </div>
              <div className="grid gap-4 md:grid-cols-2">{grouped.archiveResults.map(renderCard)}</div>
            </section>
          ) : null}

          <section className="space-y-4 border-t border-line pt-6">
            <div>
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
                Demo Simulation
              </h2>
              <SimulationNotice className="mt-1" />
            </div>
            {grouped.demo.length === 0 ? (
              <Card className="p-5 text-xs text-ink-secondary">
                Demo match ({DEMO_MATCH_ID}) is unavailable. Ensure PostgreSQL and the backend API are running.
              </Card>
            ) : (
              <div className="grid gap-4 md:grid-cols-2">{grouped.demo.map(renderCard)}</div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
