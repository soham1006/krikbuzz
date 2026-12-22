"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  Activity,
  ArrowRight,
  Bot,
  Flame,
  MessageCircle,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import {
  DEMO_MATCH_ID,
  formatDeliveryLabel,
  type BallDTO,
  type LeaderboardEntry,
  type MatchDTO,
  type MatchScoreboard,
  type PredictionDTO,
} from "@krikbuzz/shared";
import { Badge, Card, LiveDot, Skeleton } from "@/components/ui/primitives";
import { AnimatedNumber } from "@/components/match/AnimatedNumber";
import { BallChip } from "@/components/match/BallChip";
import { TeamBadge } from "@/components/match/TeamBadge";
import { LeaderboardWidget } from "@/components/match/LeaderboardWidget";
import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { api } from "@/lib/api";

export default function HomePage() {
  const { user } = useAuth();
  const [match, setMatch] = useState<MatchDTO | null>(null);
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [recentBalls, setRecentBalls] = useState<BallDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [matchRes, ballsRes, lbRes] = await Promise.all([
          api.getMatch(DEMO_MATCH_ID),
          api.getBalls(DEMO_MATCH_ID, 0, 120),
          api.getLeaderboard(DEMO_MATCH_ID),
        ]);
        if (!active) return;
        setMatch(matchRes.match);
        setScoreboard(matchRes.match.scoreboard);
        setRecentBalls(ballsRes.balls);
        setLeaderboard(lbRes.leaderboard);
      } catch {
        // handled cleanly via empty/offline fallback UI
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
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
    onPredictionsScored: useCallback(() => {
      void api.getLeaderboard(DEMO_MATCH_ID).then((r) => setLeaderboard(r.leaderboard)).catch(() => {});
      if (user) {
        void api.getMyPredictions(DEMO_MATCH_ID).then((r) => setMyPredictions(r.predictions)).catch(() => {});
      }
    }, [user]),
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
            <Badge variant="live" className="mb-4">
              <LiveDot />
              <span>Real-Time Match Engine</span>
            </Badge>
            <h1 className="font-display text-4xl font-extrabold uppercase tracking-tight text-ink-primary sm:text-5xl lg:text-6xl">
              CRICKET.{" "}
              <span className="text-accent-lime">WITHOUT THE WAIT.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg">
              Every delivery. Every prediction. Every conversation. Live.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                href="/matches/demo"
                className="inline-flex h-11 items-center gap-2 rounded-md bg-accent-lime px-5 text-sm font-bold text-bg transition hover:bg-[#d5ff78]"
              >
                <span>Open Match Centre</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/predictions"
                className="inline-flex h-11 items-center gap-2 rounded-md border border-line-strong bg-bg-card px-5 text-sm font-semibold text-ink-primary transition hover:bg-bg-elevated"
              >
                <Target className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
                <span>Predict Next Over</span>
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
            ) : match && scoreboard ? (
              <Card className="overflow-hidden border-line-strong bg-bg-card">
                <div className="flex items-center justify-between border-b border-line bg-bg-secondary/80 px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Badge variant="live">
                      <LiveDot />
                      <span>LIVE</span>
                    </Badge>
                    <span className="text-xs font-medium text-ink-secondary">{match.series}</span>
                  </div>
                  <span className="num font-mono text-xs text-ink-muted">{match.format}</span>
                </div>

                <div className="space-y-4 p-5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3">
                      <TeamBadge
                        shortName={scoreboard.battingTeam}
                        color={scoreboard.battingTeam === match.teamAShort ? match.teamAColor : match.teamBColor}
                        size="lg"
                        batting
                      />
                      <div>
                        <p className="font-display text-2xl font-extrabold tracking-wide text-ink-primary">
                          {scoreboard.battingTeam} vs {scoreboard.bowlingTeam}
                        </p>
                        <p className="text-xs text-ink-secondary">
                          Batting: {scoreboard.battingTeam === match.teamAShort ? match.teamA : match.teamB}
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="font-display text-4xl font-extrabold text-ink-primary">
                        <AnimatedNumber value={scoreboard.runs} className="text-accent-lime" />
                        <span className="text-ink-muted">/</span>
                        <AnimatedNumber value={scoreboard.wickets} />
                      </div>
                      <p className="num text-xs font-semibold text-ink-secondary">
                        {scoreboard.overs} ov • RR <span className="text-accent-cyan">{scoreboard.runRate.toFixed(2)}</span>
                      </p>
                    </div>
                  </div>

                  <div className="rounded-md border border-line bg-bg-secondary/75 px-3 py-2 text-xs font-medium text-ink-primary">
                    {scoreboard.statusText}
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 overflow-x-auto">
                      <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        Over {scoreboard.currentOver}
                      </span>
                      {scoreboard.currentOverBalls.map((b) => (
                        <BallChip key={b.seq} ball={b} size="sm" />
                      ))}
                    </div>
                    <Link
                      href="/matches/demo"
                      className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-accent-lime hover:underline"
                    >
                      <span>View Match Centre</span>
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </Card>
            ) : (
              <Card className="p-6 text-sm text-ink-secondary">
                Connecting to live match feed...
              </Card>
            )}
          </motion.div>
        </div>
      </section>

      <section aria-labelledby="live-now-heading" className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="mb-4 flex items-center justify-between">
          <h2 id="live-now-heading" className="flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide text-ink-primary">
            <Radio className="h-5 w-5 text-accent-lime" aria-hidden="true" />
            Live Now
          </h2>
          <Link href="/matches" className="text-xs font-semibold text-accent-cyan hover:underline">
            All matches
          </Link>
        </div>

        {match && scoreboard ? (
          <Card className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <TeamBadge shortName={match.teamAShort} color={match.teamAColor} batting={scoreboard.battingTeam === match.teamAShort} />
              <div>
                <p className="text-sm font-bold text-ink-primary">
                  {match.teamA} ({match.teamAShort}) vs {match.teamB} ({match.teamBShort})
                </p>
                <p className="mt-0.5 text-xs text-ink-secondary">
                  {match.venue} • {scoreboard.statusText}
                </p>
              </div>
            </div>
            <div className="flex items-center justify-between gap-5 sm:justify-end">
              <div className="num text-right">
                <p className="font-display text-2xl font-extrabold text-accent-lime">
                  {scoreboard.battingTeam} {scoreboard.runs}/{scoreboard.wickets}
                </p>
                <p className="text-xs text-ink-secondary">{scoreboard.overs} overs</p>
              </div>
              <Link
                href="/matches/demo"
                className="inline-flex h-9 items-center rounded-md bg-accent-lime px-4 text-xs font-bold text-bg transition hover:bg-[#d5ff78]"
              >
                Watch Live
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
