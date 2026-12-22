"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Bot,
  Flame,
  Globe,
  MessageCircle,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import {
  DEMO_MATCH_ID,
  SIMULATION_DISCLAIMER,
  formatDeliveryLabel,
  selectFeaturedMatch,
  type BallDTO,
  type CricketProviderStatus,
  type LeaderboardEntry,
  type MatchDTO,
  type MatchScoreboard,
  type PredictionDTO,
} from "@krikbuzz/shared";
import { Badge, Card, Skeleton } from "@/components/ui/primitives";
import { AnimatedNumber } from "@/components/match/AnimatedNumber";
import { BallChip } from "@/components/match/BallChip";
import {
  LastUpdatedLabel,
  MatchStatusBadge,
  SimulationBadge,
  SimulationNotice,
} from "@/components/match/SimulationBadge";
import { formatIstDateTime } from "@/lib/utils";
import { TeamBadge } from "@/components/match/TeamBadge";
import { LeaderboardWidget } from "@/components/match/LeaderboardWidget";
import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { api } from "@/lib/api";

export default function HomePage() {
  const { user } = useAuth();
  const [matches, setMatches] = useState<MatchDTO[]>([]);
  const [providerStatus, setProviderStatus] = useState<CricketProviderStatus | null>(null);
  const [match, setMatch] = useState<MatchDTO | null>(null);
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [recentBalls, setRecentBalls] = useState<BallDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    async function load() {
      try {
        const [matchesRes, provRes, matchRes, ballsRes, lbRes] = await Promise.all([
          api.getMatches(),
          api.getProviderStatus().catch(() => null),
          api.getMatch(DEMO_MATCH_ID),
          api.getBalls(DEMO_MATCH_ID, 0, 120),
          api.getLeaderboard(DEMO_MATCH_ID),
        ]);
        if (!active) return;
        setMatches(matchesRes.matches);
        setProviderStatus(provRes);
        setMatch(matchRes.match);
        setScoreboard(matchRes.match.scoreboard);
        setRecentBalls(ballsRes.balls);
        setLeaderboard(lbRes.leaderboard);
      } catch {
        // Retry automatically until the API/DB is reachable (no manual refresh needed)
        if (active) {
          retryTimer = setTimeout(() => void load(), 3000);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    void api
      .getMyPredictions(DEMO_MATCH_ID)
      .then((res) => setMyPredictions(res.predictions))
      .catch(() => {});
  }, [user]);

  const featured = useMemo(() => selectFeaturedMatch(matches), [matches]);
  const heroRealMatch = featured.match;
  const liveRealMatches = featured.grouped.live;
  const upcomingRealMatches = featured.grouped.upcoming;
  const recentRealResults = featured.grouped.recentResults;

  useMatchSocket({
    matchId: DEMO_MATCH_ID,
    initialLastSeq: match?.lastSeq ?? 0,
    enabled: Boolean(match),
    onBall: useCallback((ball: BallDTO) => {
      setRecentBalls((prev) => (prev.some((b) => b.seq === ball.seq) ? prev : [...prev, ball]));
    }, []),
    onCommentary: useCallback((seq: number, text: string, source: "ai" | "fallback") => {
      setRecentBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary: text, commentarySource: source } : b))
      );
    }, []),
    onScoreboard: useCallback((sb: MatchScoreboard) => {
      setScoreboard(sb);
    }, []),
    onMatchUpdate: useCallback((updated: MatchDTO) => {
      setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    }, []),
    onPredictionsScored: useCallback(() => {
      void api.getLeaderboard(DEMO_MATCH_ID).then((r) => setLeaderboard(r.leaderboard)).catch(() => {});
      if (user) {
        void api.getMyPredictions(DEMO_MATCH_ID).then((r) => setMyPredictions(r.predictions)).catch(() => {});
      }
    }, [user]),
  });

  // Subscribe to real international hero match updates via WebSocket when one exists
  useMatchSocket({
    matchId: heroRealMatch?.id ?? "",
    initialLastSeq: 0,
    enabled: Boolean(heroRealMatch?.id),
    onMatchUpdate: useCallback((updated: MatchDTO) => {
      setMatches((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
    }, []),
  });

  const trendingMoments = useMemo(() => {
    return [...recentBalls]
      .filter((b) => b.isWicket || b.runs === 6 || b.runs === 4)
      .sort((a, b) => b.seq - a.seq)
      .slice(0, 5);
  }, [recentBalls]);

  return (
    <div className="space-y-12 pb-14">
      <section className="broadcast-grid relative border-b border-line bg-bg-secondary/50">
        <div className="mx-auto grid max-w-7xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:items-center lg:py-14">
          <div>
            {heroRealMatch ? (
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <MatchStatusBadge match={heroRealMatch} />
                <LastUpdatedLabel iso={heroRealMatch.lastSyncedAt} delayed={heroRealMatch.isDataDelayed} />
              </div>
            ) : (
              <Badge variant="cyan" className="mb-4">
                <Globe className="h-3 w-3" aria-hidden="true" />
                <span>INTERNATIONAL CRICKET HUB</span>
              </Badge>
            )}
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-ink-primary sm:text-5xl lg:text-6xl">
              CRICKET.{" "}
              <span className="text-accent-lime">WITHOUT THE WAIT.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Verified international scores alongside an always-running demo simulation with predictions and AI analyst Q&amp;A.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href={heroRealMatch ? `/matches/${heroRealMatch.id}` : "/matches"}
                className="inline-flex h-11 items-center gap-2 rounded-md bg-accent-lime px-5 text-sm font-bold text-bg transition hover:bg-[#d5ff78]"
              >
                <span>{heroRealMatch ? "Open Featured Match" : "Browse Matches"}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/matches/demo"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-bg-card px-5 text-sm font-semibold text-ink-primary transition hover:bg-bg-elevated"
              >
                <Target className="h-4 w-4 text-accent-amber" aria-hidden="true" />
                <span>Open Demo Simulation</span>
              </Link>
            </div>
          </div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            {loading ? (
              <Skeleton className="h-64 w-full" />
            ) : heroRealMatch ? (
              <Card className="overflow-hidden border-line-strong bg-bg-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-bg-secondary/80 px-4 py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <MatchStatusBadge match={heroRealMatch} />
                    <span className="truncate text-xs font-medium text-ink-secondary">
                      {heroRealMatch.series}
                    </span>
                  </div>
                  <span className="num font-mono text-xs text-ink-muted">{heroRealMatch.format}</span>
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <TeamBadge
                        shortName={heroRealMatch.teamAShort}
                        color={heroRealMatch.teamAColor}
                        size="lg"
                        batting={heroRealMatch.status === "live"}
                      />
                      <div>
                        <p className="font-display text-2xl font-extrabold tracking-wide text-ink-primary">
                          {heroRealMatch.teamAShort} vs {heroRealMatch.teamBShort}
                        </p>
                        <p className="text-xs text-ink-secondary">
                          {heroRealMatch.teamA} vs {heroRealMatch.teamB}
                        </p>
                      </div>
                    </div>

                    {heroRealMatch.providerScores && heroRealMatch.providerScores.length > 0 ? (
                      <div className="num text-right">
                        <div className="font-display text-3xl font-extrabold text-accent-lime">
                          {heroRealMatch.providerScores[heroRealMatch.providerScores.length - 1].runs}/
                          {heroRealMatch.providerScores[heroRealMatch.providerScores.length - 1].wickets}
                        </div>
                        <p className="text-xs font-semibold text-ink-secondary">
                          {heroRealMatch.providerScores[heroRealMatch.providerScores.length - 1].overs} ov
                        </p>
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-1.5 rounded-md border border-line bg-bg-secondary/60 px-3 py-2 text-xs text-ink-primary">
                    <p className="font-medium">{heroRealMatch.statusText}</p>
                    <p className="text-[11px] text-ink-muted">
                      {heroRealMatch.startTimeUtc ? `${formatIstDateTime(heroRealMatch.startTimeUtc)}` : ""}
                      {heroRealMatch.startTimeUtc && heroRealMatch.venue && heroRealMatch.venue !== "TBD" ? " • " : ""}
                      {heroRealMatch.venue && heroRealMatch.venue !== "TBD" ? heroRealMatch.venue : ""}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <LastUpdatedLabel
                      iso={heroRealMatch.lastSyncedAt}
                      delayed={heroRealMatch.isDataDelayed}
                    />
                    <Link
                      href={`/matches/${heroRealMatch.id}`}
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-lime hover:underline"
                    >
                      <span>View Match Centre</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            ) : (
              <Card className="overflow-hidden border-line-strong bg-bg-card p-6">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-accent-cyan/35 bg-accent-cyan/10 text-accent-cyan">
                    <Globe className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-2">
                    <h2 className="font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
                      {providerStatus && !providerStatus.configured
                        ? "Live International Feed Not Configured"
                        : "No live international matches right now."}
                    </h2>
                    <p className="text-xs leading-relaxed text-ink-secondary">
                      {providerStatus && !providerStatus.configured
                        ? "Add CRICKET_API_KEY in the backend .env to sync genuine Test, ODI, and T20I fixtures from Cricket Data API (free tier ~100 req/day). We never label simulated data as a real live fixture."
                        : providerStatus?.quotaExhausted
                          ? "Daily Cricket Data API quota guard reached. Cached international fixtures resume after the UTC reset."
                          : "No live international matches, upcoming fixtures, or results from the last 48 hours are currently available. Older completed matches remain accessible in the Matches archive."}
                    </p>
                    {providerStatus?.lastSuccessAt ? (
                      <LastUpdatedLabel iso={providerStatus.lastSuccessAt} />
                    ) : null}
                    <div className="flex flex-wrap gap-2 pt-2">
                      <Link
                        href="/matches"
                        className="inline-flex h-8 items-center rounded-md border border-line-strong bg-bg-secondary px-3 text-xs font-semibold text-ink-primary hover:bg-bg-elevated"
                      >
                        Matches Directory
                      </Link>
                      <Link
                        href="/matches/demo"
                        className="inline-flex h-8 items-center rounded-md border border-accent-amber/40 bg-accent-amber/10 px-3 text-xs font-semibold text-accent-amber hover:bg-accent-amber/20"
                      >
                        Try Demo Simulation
                      </Link>
                    </div>
                  </div>
                </div>
              </Card>
            )}
          </motion.div>
        </div>
      </section>

      {liveRealMatches.length > 0 || upcomingRealMatches.length > 0 || recentRealResults.length > 0 ? (
        <div className="mx-auto max-w-7xl space-y-10 px-4 sm:px-6">
          {providerStatus?.lastSuccessAt ? (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-2 text-xs text-ink-muted">
              <span>International cricket feed powered by Cricket Data API</span>
              <LastUpdatedLabel iso={providerStatus.lastSuccessAt} />
            </div>
          ) : null}

          {liveRealMatches.length > 0 ? (
            <section aria-labelledby="live-intl-heading">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="live-intl-heading" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
                  <Radio className="h-5 w-5 text-accent-lime" aria-hidden="true" />
                  Live International Matches
                </h2>
                <Link href="/matches" className="text-xs font-semibold text-accent-cyan hover:underline">
                  All matches
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {liveRealMatches.map((m) => (
                  <Card key={m.id} className="flex flex-col justify-between gap-3 border-accent-lime/35 p-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <MatchStatusBadge match={m} />
                        <span className="num font-mono text-[11px] text-ink-muted">{m.format}</span>
                      </div>
                      <p className="text-sm font-bold text-ink-primary">
                        {m.teamA} vs {m.teamB}
                      </p>
                      <p className="truncate text-xs text-ink-secondary">{m.series}</p>
                      {m.providerScores && m.providerScores.length > 0 ? (
                        <div className="num space-y-0.5 text-xs text-ink-secondary">
                          {m.providerScores.slice(0, 2).map((s, idx) => (
                            <p key={`${m.id}-${idx}`} className="flex justify-between gap-2">
                              <span className="truncate">{s.inning}</span>
                              <strong className="shrink-0 text-accent-lime">
                                {s.runs}/{s.wickets} ({s.overs})
                              </strong>
                            </p>
                          ))}
                        </div>
                      ) : null}
                      <p className="text-xs font-medium text-ink-primary">{m.statusText}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <LastUpdatedLabel iso={m.lastSyncedAt} delayed={m.isDataDelayed} />
                      <Link
                        href={`/matches/${m.id}`}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-lime hover:underline"
                      >
                        <span>Open</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          {upcomingRealMatches.length > 0 ? (
            <section aria-labelledby="upcoming-intl-heading">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="upcoming-intl-heading" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
                  <Globe className="h-5 w-5 text-accent-cyan" aria-hidden="true" />
                  Upcoming International Fixtures
                </h2>
                <Link href="/matches" className="text-xs font-semibold text-accent-cyan hover:underline">
                  View schedule ({upcomingRealMatches.length})
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {upcomingRealMatches.slice(0, 6).map((m) => (
                  <Card key={m.id} className="flex flex-col justify-between gap-3 p-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <MatchStatusBadge match={m} />
                        <span className="num font-mono text-[11px] text-ink-muted">{m.format}</span>
                      </div>
                      <p className="text-sm font-bold text-ink-primary">
                        {m.teamA} vs {m.teamB}
                      </p>
                      <p className="truncate text-xs text-ink-secondary">{m.series}</p>
                      {m.startTimeUtc ? (
                        <p className="num text-xs font-semibold text-accent-cyan">
                          {formatIstDateTime(m.startTimeUtc)}
                        </p>
                      ) : null}
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <span className="truncate text-[11px] text-ink-muted">
                        {m.venue && m.venue !== "TBD" ? m.venue : "Venue TBA"}
                      </span>
                      <Link
                        href={`/matches/${m.id}`}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-cyan hover:underline"
                      >
                        <span>Details</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}

          {recentRealResults.length > 0 ? (
            <section aria-labelledby="recent-intl-heading">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                <h2 id="recent-intl-heading" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
                  <Trophy className="h-5 w-5 text-ink-secondary" aria-hidden="true" />
                  Recent Results (Last 48 Hours)
                </h2>
                <Link href="/matches#archive" className="text-xs font-semibold text-accent-cyan hover:underline">
                  Full archive
                </Link>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {recentRealResults.slice(0, 6).map((m) => (
                  <Card key={m.id} className="flex flex-col justify-between gap-3 p-4">
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <MatchStatusBadge match={m} />
                        <span className="num font-mono text-[11px] text-ink-muted">{m.format}</span>
                      </div>
                      <p className="text-sm font-bold text-ink-primary">
                        {m.teamA} vs {m.teamB}
                      </p>
                      <p className="truncate text-xs text-ink-secondary">{m.series}</p>
                      {m.providerScores && m.providerScores.length > 0 ? (
                        <div className="num space-y-0.5 text-xs text-ink-secondary">
                          {m.providerScores.slice(0, 2).map((s, idx) => (
                            <p key={`${m.id}-${idx}`} className="flex justify-between gap-2">
                              <span className="truncate">{s.inning}</span>
                              <strong className="shrink-0 text-ink-primary">
                                {s.runs}/{s.wickets} ({s.overs})
                              </strong>
                            </p>
                          ))}
                        </div>
                      ) : null}
                      <p className="text-xs font-medium text-accent-lime">{m.statusText}</p>
                    </div>
                    <div className="flex items-center justify-between gap-2 border-t border-line pt-2.5">
                      <span className="num text-[11px] text-ink-muted">
                        {formatIstDateTime(m.startTimeUtc)}
                      </span>
                      <Link
                        href={`/matches/${m.id}`}
                        className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-cyan hover:underline"
                      >
                        <span>Summary</span>
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </Link>
                    </div>
                  </Card>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      <section aria-labelledby="demo-sim-heading" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <h2 id="demo-sim-heading" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
            <Radio className="h-5 w-5 text-accent-amber" aria-hidden="true" />
            Demo Simulation
          </h2>
          <Link href="/matches" className="text-xs font-semibold text-accent-cyan hover:underline">
            All matches
          </Link>
        </div>

        {match && scoreboard ? (
          <Card className="flex flex-col justify-between gap-4 border-accent-amber/25 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <TeamBadge shortName={match.teamAShort} color={match.teamAColor} batting={scoreboard.battingTeam === match.teamAShort} />
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-bold text-ink-primary">
                    {match.teamA} ({match.teamAShort}) vs {match.teamB} ({match.teamBShort})
                  </p>
                  <SimulationBadge label="SIMULATED" />
                </div>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {match.venue} • {scoreboard.statusText}
                </p>
                <SimulationNotice className="mt-1" text={match.simulationNotice ?? SIMULATION_DISCLAIMER} />
              </div>
            </div>
            <div className="flex items-center justify-between gap-5 sm:justify-end">
              <div className="num text-right">
                <p className="font-display text-2xl font-extrabold text-accent-lime">
                  {scoreboard.battingTeam}{" "}
                  <AnimatedNumber value={scoreboard.runs} className="text-accent-lime" />/
                  <AnimatedNumber value={scoreboard.wickets} />
                </p>
                <p className="text-xs text-ink-secondary">{scoreboard.overs} overs</p>
              </div>
              <Link
                href="/matches/demo"
                className="inline-flex h-9 items-center rounded-md bg-accent-lime px-4 text-xs font-bold text-bg transition hover:bg-[#d5ff78]"
              >
                Open Simulation
              </Link>
            </div>
          </Card>
        ) : (
          <Skeleton className="h-24 w-full" />
        )}
      </section>

      <section className="mx-auto grid max-w-7xl gap-6 px-4 sm:px-6 lg:grid-cols-3">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Target className="h-4 w-4 text-accent-lime" aria-hidden="true" />
              Your Predictions
            </h2>
            <Link href="/predictions" className="text-xs font-semibold text-accent-cyan hover:underline">
              Predict now
            </Link>
          </div>
          <Card className="p-4">
            {!user ? (
              <div className="space-y-3 py-2">
                <p className="text-sm font-medium text-ink-primary">Predict runs per over &amp; climb ranks</p>
                <p className="text-xs leading-relaxed text-ink-secondary">
                  Lock 0-5, 6-10, or 11+ before each over begins. Earn 10 points for an exact call or 3 points for an adjacent bucket.
                </p>
                <Link
                  href="/login"
                  className="inline-flex h-9 items-center rounded-md bg-accent-lime px-3.5 text-xs font-bold text-bg transition hover:bg-[#d5ff78]"
                >
                  Sign in to Play
                </Link>
              </div>
            ) : myPredictions.length === 0 ? (
              <div className="space-y-3 py-2">
                <p className="text-sm font-medium text-ink-primary">No predictions placed yet</p>
                <p className="text-xs text-ink-secondary">
                  Over {scoreboard?.nextPredictableOver.over ?? 1} is waiting for your call.
                </p>
                <Link
                  href="/predictions"
                  className="inline-flex h-9 items-center rounded-md bg-accent-lime px-3.5 text-xs font-bold text-bg"
                >
                  Place First Prediction
                </Link>
              </div>
            ) : (
              <div className="space-y-2">
                {myPredictions.slice(0, 5).map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded border border-line bg-bg-secondary px-3 py-2 text-xs"
                  >
                    <span className="num text-ink-secondary">
                      Inn {((p.innings - 1) % 2) + 1} • Ov {p.over} ({p.bucket})
                    </span>
                    {p.scored ? (
                      <Badge variant={p.points === 10 ? "lime" : p.points === 3 ? "cyan" : "default"}>
                        +{p.points} pts
                      </Badge>
                    ) : (
                      <Badge variant="amber">Pending</Badge>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Trophy className="h-4 w-4 text-accent-lime" aria-hidden="true" />
              Top Fans
            </h2>
            <Link href="/leaderboard" className="text-xs font-semibold text-accent-cyan hover:underline">
              Full standings
            </Link>
          </div>
          <LeaderboardWidget entries={leaderboard} loading={loading} currentUserId={user?.id} compact />
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-display text-xl font-bold uppercase tracking-wide text-ink-primary">
              <Flame className="h-4 w-4 text-accent-wicket" aria-hidden="true" />
              Trending Match Moments
            </h2>
            <Link href="/matches/demo" className="text-xs font-semibold text-accent-cyan hover:underline">
              Commentary
            </Link>
          </div>
          <Card className="divide-y divide-line">
            {trendingMoments.length === 0 ? (
              <p className="p-4 text-xs text-ink-secondary">
                Boundaries and wickets will highlight here as deliveries arrive.
              </p>
            ) : (
              trendingMoments.map((b) => (
                <div key={b.seq} className="flex items-start gap-3 p-3.5">
                  <BallChip ball={b} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between text-[11px] text-ink-muted">
                      <span className="num font-mono font-semibold text-ink-secondary">
                        {formatDeliveryLabel(b.over, b.ball)} • {b.batter}
                      </span>
                      <span>{b.bowler}</span>
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-primary">
                      {b.commentary}
                    </p>
                  </div>
                </div>
              ))
            )}
          </Card>
        </div>
      </section>

      <section aria-labelledby="why-heading" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-6">
          <h2 id="why-heading" className="font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
            Why Krikbuzz Live
          </h2>
          <p className="mt-1 text-sm text-ink-secondary">
            Engineered for sub-second delivery updates, verified statistics, and live fan competition.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              icon: Zap,
              title: "Race-Free WebSocket Hub",
              desc: "Sequence-numbered events with automatic gap detection and seamless reconnect replay from your last seen ball.",
            },
            {
              icon: Bot,
              title: "Grounded Gemini AI",
              desc: "Live commentary and Ask the Match answers built strictly over verified PostgreSQL delivery ledgers.",
            },
            {
              icon: Activity,
              title: "Real Cricket Engine",
              desc: "Tracks strike rotation, legal vs extra balls, run rates, maiden overs, and automatic innings transitions.",
            },
            {
              icon: ShieldCheck,
              title: "Moderated Fan Rooms",
              desc: "Sliding-window rate limiting and AI toxicity filtering keep every match room fast and welcoming.",
            },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <Card key={item.title} className="p-5">
                <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-md border border-accent-lime/35 bg-accent-lime/10 text-accent-lime">
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="text-sm font-semibold text-ink-primary">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-ink-secondary">{item.desc}</p>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
}
