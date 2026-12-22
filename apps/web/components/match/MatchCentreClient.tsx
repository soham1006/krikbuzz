"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  Activity,
  Bot,
  ListOrdered,
  MessageCircle,
  MessageSquareText,
  RefreshCw,
  Target,
} from "lucide-react";
import type {
  BallDTO,
  ChatMessageDTO,
  LeaderboardEntry,
  MatchDTO,
  MatchScoreboard,
  PredictionDTO,
} from "@krikbuzz/shared";
import { Button, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { ScoreboardHero } from "@/components/match/ScoreboardHero";
import { CommentaryTab } from "@/components/match/CommentaryTab";
import { ScorecardTab } from "@/components/match/ScorecardTab";
import { PredictionsPanel } from "@/components/match/PredictionsPanel";
import { FanChatTab } from "@/components/match/FanChatTab";
import { AskMatchTab } from "@/components/match/AskMatchTab";
import { LeaderboardWidget } from "@/components/match/LeaderboardWidget";
import { isMatchSimulated } from "@/components/match/SimulationBadge";
import { useAuth } from "@/hooks/useAuth";
import { useMatchSocket } from "@/hooks/useMatchSocket";
import { useToast } from "@/hooks/useToast";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";

type MatchTabKey = "commentary" | "scorecard" | "predictions" | "chat" | "ask";

const TABS: Array<{ key: MatchTabKey; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { key: "commentary", label: "Commentary", icon: MessageSquareText },
  { key: "scorecard", label: "Scorecard", icon: ListOrdered },
  { key: "predictions", label: "Predictions", icon: Target },
  { key: "chat", label: "Fan Chat", icon: MessageCircle },
  { key: "ask", label: "Ask AI", icon: Bot },
];

export function MatchCentreClient({ matchId }: { matchId: string }) {
  const { user } = useAuth();
  const { toast } = useToast();

  const [match, setMatch] = useState<MatchDTO | null>(null);
  const [scoreboard, setScoreboard] = useState<MatchScoreboard | null>(null);
  const [balls, setBalls] = useState<BallDTO[]>([]);
  const [chatMessages, setChatMessages] = useState<ChatMessageDTO[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [myPredictions, setMyPredictions] = useState<PredictionDTO[]>([]);
  const [activeTab, setActiveTab] = useState<MatchTabKey>("commentary");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [flashEvent, setFlashEvent] = useState<{ kind: "wicket" | "six" | "four"; ball: BallDTO } | null>(null);

  const flashTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const loadInitial = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [matchRes, ballsRes, chatRes, lbRes] = await Promise.all([
        api.getMatch(matchId),
        api.getBalls(matchId, 0, 250),
        api.getChat(matchId, 60),
        api.getLeaderboard(matchId),
      ]);
      setMatch(matchRes.match);
      setScoreboard(matchRes.match.scoreboard);
      setBalls(ballsRes.balls);
      setChatMessages(chatRes.messages);
      setLeaderboard(lbRes.leaderboard);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load live match data.");
    } finally {
      setLoading(false);
    }
  }, [matchId]);

  useEffect(() => {
    void loadInitial();
  }, [loadInitial]);

  useEffect(() => {
    if (!user) {
      setMyPredictions([]);
      return;
    }
    void api
      .getMyPredictions(matchId)
      .then((res) => setMyPredictions(res.predictions))
      .catch(() => {});
  }, [matchId, user]);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    };
  }, []);

  const triggerFlash = useCallback((ball: BallDTO) => {
    let kind: "wicket" | "six" | "four" | null = null;
    if (ball.isWicket) kind = "wicket";
    else if (ball.runs === 6) kind = "six";
    else if (ball.runs === 4) kind = "four";
    if (!kind) return;
    setFlashEvent({ kind, ball });
    if (flashTimerRef.current) clearTimeout(flashTimerRef.current);
    flashTimerRef.current = setTimeout(() => setFlashEvent(null), 3200);
  }, []);

  const { status: wsStatus } = useMatchSocket({
    matchId,
    initialLastSeq: match?.lastSeq ?? 0,
    enabled: !loading && !error && Boolean(match),
    onBall: useCallback(
      (ball: BallDTO) => {
        setBalls((prev) => {
          if (prev.some((b) => b.seq === ball.seq)) return prev;
          return [...prev, ball];
        });
        triggerFlash(ball);
      },
      [triggerFlash]
    ),
    onCommentary: useCallback((seq: number, text: string, source: "ai" | "fallback") => {
      setBalls((prev) =>
        prev.map((b) => (b.seq === seq ? { ...b, commentary: text, commentarySource: source } : b))
      );
    }, []),
    onChat: useCallback((msg: ChatMessageDTO) => {
      setChatMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev, msg];
      });
    }, []),
    onScoreboard: useCallback((sb: MatchScoreboard) => {
      setScoreboard(sb);
    }, []),
    onMatchUpdate: useCallback(
      (updated: MatchDTO) => {
        if (updated.id !== matchId) return;
        setMatch(updated);
        setScoreboard(updated.scoreboard);
      },
      [matchId]
    ),
    onPredictionsScored: useCallback(
      (evt: { innings: number; over: number; totalRuns: number; actualBucket: string; scoredCount: number }) => {
        void api.getLeaderboard(matchId).then((r) => setLeaderboard(r.leaderboard)).catch(() => {});
        if (user) {
          void api.getMyPredictions(matchId).then((r) => setMyPredictions(r.predictions)).catch(() => {});
        }
        toast({
          kind: "event",
          title: `Over ${evt.over} scored: ${evt.totalRuns} runs (${evt.actualBucket})`,
          description: `${evt.scoredCount} fan prediction${evt.scoredCount === 1 ? "" : "s"} evaluated.`,
        });
      },
      [matchId, toast, user]
    ),
  });

  const handleTabKeyDown = (e: React.KeyboardEvent, idx: number) => {
    let nextIdx = idx;
    if (e.key === "ArrowRight") nextIdx = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") nextIdx = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") nextIdx = 0;
    else if (e.key === "End") nextIdx = TABS.length - 1;
    else return;
    e.preventDefault();
    setActiveTab(TABS[nextIdx].key);
    tabRefs.current[nextIdx]?.focus();
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
        <Skeleton className="h-56 w-full" />
        <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
          <Skeleton className="h-96 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (error || !match || !scoreboard) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <EmptyState
          icon={<Activity className="h-5 w-5 text-accent-wicket" aria-hidden="true" />}
          title="Could not load Match Centre"
          description={error ?? "Match data is currently unavailable."}
          action={
            <Button type="button" onClick={() => void loadInitial()}>
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              Retry Connection
            </Button>
          }
        />
      </div>
    );
  }

  const isSim = isMatchSimulated(match);
  const hasBallByBall = match.hasBallByBall ?? isSim;

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6">
      <ScoreboardHero
        match={match}
        scoreboard={scoreboard}
        connectionStatus={wsStatus}
        flashEvent={flashEvent}
      />

      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <div className="min-w-0 space-y-4">
          <div
            role="tablist"
            aria-label="Match Centre views"
            className="flex overflow-x-auto border-b border-line"
          >
            {TABS.map((tab, idx) => {
              const selected = activeTab === tab.key;
              const Icon = tab.icon;
              const isSim = isMatchSimulated(match);
  const hasBallByBall = match.hasBallByBall ?? isSim;

  return (
                <button
                  key={tab.key}
                  ref={(el) => {
                    tabRefs.current[idx] = el;
                  }}
                  type="button"
                  role="tab"
                  id={`tab-${tab.key}`}
                  aria-selected={selected}
                  tabIndex={selected ? 0 : -1}
                  onClick={() => setActiveTab(tab.key)}
                  onKeyDown={(e) => handleTabKeyDown(e, idx)}
                  className={cn(
                    "relative inline-flex shrink-0 items-center gap-2 px-4 py-3 text-sm font-medium transition-colors",
                    selected ? "text-accent-lime" : "text-ink-secondary hover:text-ink-primary"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span>{tab.label}</span>
                  {selected ? (
                    <motion.span
                      layoutId="match-tab-underline"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                      className="absolute inset-x-0 bottom-0 h-[3px] bg-accent-lime"
                    />
                  ) : null}
                </button>
              );
            })}
          </div>

          <div role="tabpanel" aria-labelledby={`tab-${activeTab}`} className="min-w-0">
            {activeTab === "commentary" ? (
              <CommentaryTab
                balls={balls}
                isSimulated={isSim}
                hasBallByBall={hasBallByBall}
                lastSyncedAt={match.lastSyncedAt}
                isDataDelayed={match.isDataDelayed}
              />
            ) : null}
            {activeTab === "scorecard" ? (
              <ScorecardTab
                scoreboard={scoreboard}
                isSimulated={isSim}
                source={match.source}
                hasBallByBall={hasBallByBall}
                providerScores={match.providerScores ?? []}
                lastSyncedAt={match.lastSyncedAt}
                isDataDelayed={match.isDataDelayed}
              />
            ) : null}
            {activeTab === "predictions" ? (
              <PredictionsPanel
                matchId={matchId}
                scoreboard={scoreboard}
                predictions={myPredictions}
                isSimulated={isSim}
                hasBallByBall={hasBallByBall}
                onSubmitted={(p) => setMyPredictions((prev) => [p, ...prev])}
              />
            ) : null}
            {activeTab === "chat" ? (
              <FanChatTab
                matchId={matchId}
                messages={chatMessages}
                onMessagePosted={(msg) =>
                  setChatMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]))
                }
              />
            ) : null}
            {activeTab === "ask" ? (
              <AskMatchTab
                matchId={matchId}
                hasBallByBall={hasBallByBall}
                isSimulated={isSim}
              />
            ) : null}
          </div>
        </div>

        <aside aria-label="Match sidebar" className="space-y-6">
          <PredictionsPanel
            matchId={matchId}
            scoreboard={scoreboard}
            predictions={myPredictions}
            isSimulated={isSim}
            hasBallByBall={hasBallByBall}
            onSubmitted={(p) => setMyPredictions((prev) => [p, ...prev])}
            compact
          />
          <LeaderboardWidget entries={leaderboard} currentUserId={user?.id} compact />
        </aside>
      </div>
    </div>
  );
}
