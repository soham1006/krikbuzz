"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  Bot,
  Cpu,
  Globe,
  Play,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Square,
  Users,
  Zap,
} from "lucide-react";
import { DEMO_MATCH_ID, formatDeliveryLabel } from "@krikbuzz/shared";
import { Badge, Button, Card, EmptyState, LiveDot, Skeleton } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { api, ApiError } from "@/lib/api";

type AdminOverviewData = Awaited<ReturnType<typeof api.getAdminOverview>>;

export default function AdminDashboardPage() {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const loadOverview = useCallback(async () => {
    try {
      const res = await api.getAdminOverview();
      setData(res);
    } catch {
      setData(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading) return;
    if (user?.role !== "admin") {
      setLoading(false);
      return;
    }
    void loadOverview();
    const timer = setInterval(() => void loadOverview(), 5000);
    return () => clearInterval(timer);
  }, [authLoading, loadOverview, user]);

  const runAction = async (label: string, fn: () => Promise<unknown>) => {
    setBusyAction(label);
    try {
      await fn();
      await loadOverview();
      toast({ kind: "success", title: `${label} succeeded` });
    } catch (err) {
      toast({
        kind: "error",
        title: `${label} failed`,
        description: err instanceof ApiError ? err.message : "Operation error",
      });
    } finally {
      setBusyAction(null);
    }
  };

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-24 w-full" />
        <div className="grid gap-4 sm:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-28 w-full" />
          ))}
        </div>
      </div>
    );
  }

  if (!user || user.role !== "admin") {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <EmptyState
          icon={<ShieldAlert className="h-5 w-5 text-accent-wicket" aria-hidden="true" />}
          title="Admin access required"
          description="This operations console is restricted to authenticated admin accounts."
          action={
            <Link
              href={user ? "/matches/demo" : "/login"}
              className="inline-flex h-9 items-center rounded-md bg-accent-lime px-4 text-xs font-bold text-bg"
            >
              {user ? "Return to Match Centre" : "Sign in"}
            </Link>
          }
        />
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <EmptyState
          icon={<Activity className="h-5 w-5 text-accent-wicket" aria-hidden="true" />}
          title="Could not load admin telemetry"
          description="Verify that the backend API is running and try refreshing."
          action={
            <Button type="button" onClick={() => void loadOverview()}>
              Retry
            </Button>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-line pb-4">
        <div>
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-6 w-6 text-accent-cyan" aria-hidden="true" />
            <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
              Operations Console
            </h1>
          </div>
          <p className="mt-1 text-xs text-ink-secondary">
            Simulator control, WebSocket telemetry, Gemini AI status, and chat safety logs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {data.simulator.running ? (
            <Button
              type="button"
              variant="danger"
              size="sm"
              disabled={busyAction !== null}
              onClick={() => void runAction("Stop Simulator", () => api.stopSimulator())}
            >
              <Square className="h-3.5 w-3.5" aria-hidden="true" />
              Stop Simulator
            </Button>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="sm"
              disabled={busyAction !== null}
              onClick={() => void runAction("Start Simulator", () => api.startSimulator())}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Start Simulator
            </Button>
          )}

          <Button
            type="button"
            variant="cyan"
            size="sm"
            disabled={busyAction !== null}
            onClick={() => void runAction("Simulate Delivery", () => api.simulateBall(DEMO_MATCH_ID))}
          >
            <Zap className="h-3.5 w-3.5" aria-hidden="true" />
            Deliver Ball Now
          </Button>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={busyAction !== null}
            onClick={() => void loadOverview()}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Ball Simulator
            </span>
            <Badge variant={data.simulator.running ? "live" : "amber"}>
              {data.simulator.running ? <LiveDot /> : null}
              <span>{data.simulator.running ? "RUNNING" : "PAUSED"}</span>
            </Badge>
          </div>
          <p className="num mt-2 font-display text-2xl font-bold text-ink-primary">
            {data.simulator.intervalMs} ms
          </p>
          <p className="num mt-1 text-xs text-ink-secondary">
            Session balls: {data.simulator.generatedInSession} • Match: {data.simulator.matchId}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              WebSocket Hub
            </span>
            <Badge variant="cyan">{data.websocket.busMode}</Badge>
          </div>
          <p className="num mt-2 font-display text-2xl font-bold text-accent-cyan">
            {data.websocket.totalClients} connected
          </p>
          <p className="mt-1 text-xs text-ink-secondary">
            Active rooms: {data.websocket.rooms.length}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Gemini AI Service
            </span>
            <Badge variant={data.ai.configured ? "live" : "default"}>
              <Bot className="h-3 w-3" aria-hidden="true" />
              {data.ai.mode}
            </Badge>
          </div>
          <p className="mt-2 truncate text-sm font-semibold text-ink-primary">
            QA: {data.ai.qaModel}
          </p>
          <p className="num mt-1 text-xs text-ink-secondary">
            Queue depth: {data.ai.commentaryQueueDepth} • Comm: {data.ai.commentaryModel}
          </p>
        </Card>

        <Card className="p-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              System Health
            </span>
            <Badge variant="live">
              <Cpu className="h-3 w-3" aria-hidden="true" />
              {data.system.status}
            </Badge>
          </div>
          <p className="num mt-2 font-display text-2xl font-bold text-ink-primary">
            {data.system.memoryMb} MB
          </p>
          <p className="num mt-1 text-xs text-ink-secondary">
            Uptime: {data.system.uptimeSeconds}s • {data.system.nodeVersion}
          </p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Globe className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-ink-primary">Cricket Data API (CricAPI)</h2>
              <Badge
                variant={
                  !data.cricketProvider?.configured
                    ? "amber"
                    : data.cricketProvider.quotaExhausted
                      ? "wicket"
                      : data.cricketProvider.pollingActive
                        ? "live"
                        : "cyan"
                }
              >
                {!data.cricketProvider?.configured
                  ? "NOT CONFIGURED"
                  : data.cricketProvider.quotaExhausted
                    ? "QUOTA PAUSED"
                    : data.cricketProvider.pollingActive
                      ? "POLLING"
                      : "STANDBY"}
              </Badge>
              {data.cricketProvider?.hasLeaderLock ? (
                <Badge variant="default">Leader Lock</Badge>
              ) : null}
            </div>
            <p className="text-xs text-ink-secondary">
              {!data.cricketProvider?.configured
                ? "Set CRICKET_API_KEY in .env to enable live international fixture syncing (demo simulation continues independently)."
                : `Real international fixtures tracked: ${data.cricketProvider.realMatchCount} • Date (UTC): ${data.cricketProvider.dateKey}`}
            </p>
          </div>

          <Button
            type="button"
            variant="cyan"
            size="sm"
            disabled={busyAction !== null || !data.cricketProvider?.configured}
            onClick={() => void runAction("Sync International Fixtures", () => api.syncProvider())}
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Sync Now
          </Button>
        </div>

        {data.cricketProvider ? (
          <div className="mt-4 grid gap-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Daily Quota Guard
              </p>
              <p className="num mt-1 font-display text-xl font-bold text-accent-lime">
                {data.cricketProvider.requestsUsed} / {data.cricketProvider.dailyLimit}
              </p>
              <p className="num text-[11px] text-ink-secondary">
                Provider hitsToday: {data.cricketProvider.providerHitsToday ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Last Successful Sync
              </p>
              <p className="num mt-1 text-xs font-medium text-ink-primary">
                {data.cricketProvider.lastSuccessAt
                  ? new Date(data.cricketProvider.lastSuccessAt).toLocaleString()
                  : "Never"}
              </p>
              <p className="num text-[11px] text-ink-secondary">
                Status code: {data.cricketProvider.lastStatusCode ?? "—"}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Polling Intervals
              </p>
              <p className="num mt-1 text-xs font-medium text-ink-primary">
                Active: {Math.round(data.cricketProvider.activePollIntervalMs / 60000)}m • Idle:{" "}
                {Math.round(data.cricketProvider.idlePollIntervalMs / 60000)}m
              </p>
              <p className="num text-[11px] text-ink-secondary">
                Stale after: {Math.round(data.cricketProvider.staleAfterMs / 60000)}m
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Last Error / Cooldown
              </p>
              <p className="mt-1 truncate text-xs font-medium text-ink-primary">
                {data.cricketProvider.lastError ?? "None"}
              </p>
              {data.cricketProvider.blockedUntil ? (
                <p className="num text-[11px] text-accent-amber">
                  Paused until {new Date(data.cricketProvider.blockedUntil).toLocaleTimeString()}
                </p>
              ) : null}
            </div>
          </div>
        ) : null}
      </Card>

      <div className="grid gap-4 sm:grid-cols-5">
        {[
          { label: "Total Users", value: data.analytics.totalUsers },
          { label: "Persisted Balls", value: data.analytics.totalBalls },
          { label: "Predictions", value: data.analytics.totalPredictions },
          { label: "Chat Messages", value: data.analytics.totalChatMessages },
          { label: "Blocked Chats", value: data.analytics.blockedMessages },
        ].map((stat) => (
          <Card key={stat.label} className="p-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{stat.label}</p>
            <p className="num mt-1 font-display text-2xl font-extrabold text-accent-lime">{stat.value}</p>
          </Card>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Activity className="h-4 w-4 text-accent-lime" aria-hidden="true" />
              Recent Deliveries ({data.demoMatch?.scoreboard.battingTeam} {data.demoMatch?.scoreboard.runs}/{data.demoMatch?.scoreboard.wickets})
            </h2>
            <span className="num text-xs text-ink-muted">Seq #{data.demoMatch?.lastSeq ?? 0}</span>
          </div>
          <div className="max-h-96 divide-y divide-line overflow-y-auto">
            {data.recentBalls.map((b) => (
              <div key={b.seq} className="flex items-start justify-between gap-3 px-4 py-2.5 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold text-ink-primary">
                    <span className="num mr-2 font-mono text-accent-lime">#{b.seq}</span>
                    {formatDeliveryLabel(b.over, b.ball)} • {b.bowler} to {b.batter}
                  </p>
                  <p className="mt-0.5 truncate text-ink-secondary">{b.commentary}</p>
                </div>
                <Badge variant={b.isWicket ? "wicket" : b.runs >= 4 ? "lime" : "default"}>
                  {b.isWicket ? "W" : `${b.runs + b.extras}r`}
                </Badge>
              </div>
            ))}
          </div>
        </Card>

        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-line px-4 py-3">
            <h2 className="flex items-center gap-2 text-sm font-semibold text-ink-primary">
              <Users className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
              Chat Moderation Audit
            </h2>
            <span className="text-xs text-ink-muted">Latest {data.moderationLogs.length} checks</span>
          </div>
          <div className="max-h-96 divide-y divide-line overflow-y-auto">
            {data.moderationLogs.length === 0 ? (
              <p className="p-4 text-xs text-ink-secondary">No chat moderation events recorded yet.</p>
            ) : (
              data.moderationLogs.map((m) => (
                <div key={m.id} className="space-y-1 px-4 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-ink-primary">{m.userName ?? "Unknown"}</span>
                    <div className="flex items-center gap-1.5">
                      <Badge variant={m.decision.includes("blocked") ? "wicket" : "live"}>
                        {m.decision}
                      </Badge>
                      <span className="text-[10px] uppercase text-ink-muted">{m.provider}</span>
                    </div>
                  </div>
                  <p className="truncate text-ink-secondary">&ldquo;{m.text}&rdquo;</p>
                  <p className="text-[11px] text-ink-muted">{m.reason}</p>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
