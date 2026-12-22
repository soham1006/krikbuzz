"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogOut, ShieldCheck, Target, Trophy, User } from "lucide-react";
import type { PredictionDTO } from "@krikbuzz/shared";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { api } from "@/lib/api";
import { getInitials } from "@/lib/utils";

export default function ProfilePage() {
  const router = useRouter();
  const { user, loading: authLoading, logout } = useAuth();
  const [stats, setStats] = useState<{
    totalPredictions: number;
    scoredPredictions: number;
    exactPredictions: number;
    totalPoints: number;
    accuracy: number;
    chatMessages: number;
  } | null>(null);
  const [recentPredictions, setRecentPredictions] = useState<PredictionDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setLoading(false);
      return;
    }
    void api
      .me()
      .then((res) => {
        setStats(res.stats);
        setRecentPredictions(res.recentPredictions);
      })
      .finally(() => setLoading(false));
  }, [authLoading, user]);

  if (authLoading || loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
        <Skeleton className="h-32 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-lg px-4 py-14 sm:px-6">
        <EmptyState
          icon={<User className="h-5 w-5" aria-hidden="true" />}
          title="Sign in to view your profile"
          description="Track your prediction accuracy, points, and live fan activity."
          action={
            <Link
              href="/login"
              className="inline-flex h-9 items-center rounded-md bg-accent-lime px-4 text-xs font-bold text-bg"
            >
              Sign in
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6 px-4 py-8 sm:px-6">
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <div className="flex h-14 w-14 items-center justify-center rounded-md border border-accent-lime/40 bg-accent-lime/15 font-display text-2xl font-extrabold text-accent-lime">
            {getInitials(user.name)}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-ink-primary">
                {user.name}
              </h1>
              <Badge variant={user.role === "admin" ? "cyan" : "lime"}>{user.role}</Badge>
            </div>
            <p className="text-xs text-ink-secondary">{user.email}</p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {user.role === "admin" ? (
            <Link
              href="/admin"
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-accent-cyan/40 bg-accent-cyan/10 px-3 text-xs font-semibold text-accent-cyan hover:bg-accent-cyan/20"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Admin Console
            </Link>
          ) : null}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => {
              logout();
              router.push("/");
            }}
          >
            <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
            Sign Out
          </Button>
        </div>
      </Card>

      {stats ? (
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            { label: "Total Points", value: stats.totalPoints, accent: "text-accent-lime" },
            { label: "Exact Calls", value: `${stats.exactPredictions}/${stats.scoredPredictions}`, accent: "text-accent-cyan" },
            { label: "Accuracy", value: `${stats.accuracy}%`, accent: "text-ink-primary" },
            { label: "Chat Messages", value: stats.chatMessages, accent: "text-ink-primary" },
          ].map((s) => (
            <Card key={s.label} className="p-4">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">{s.label}</p>
              <p className={`num mt-1 font-display text-3xl font-extrabold ${s.accent}`}>{s.value}</p>
            </Card>
          ))}
        </div>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <div className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-accent-lime" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-ink-primary">Prediction History</h2>
          </div>
          <Link href="/predictions" className="text-xs font-semibold text-accent-cyan hover:underline">
            Predict next over
          </Link>
        </div>
        {recentPredictions.length === 0 ? (
          <div className="p-6 text-center text-xs text-ink-secondary">
            <Target className="mx-auto mb-2 h-5 w-5 text-ink-muted" aria-hidden="true" />
            No predictions placed yet.
          </div>
        ) : (
          <div className="divide-y divide-line">
            {recentPredictions.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3 text-xs">
                <div className="flex items-center gap-2.5">
                  <span className="num font-mono font-semibold text-ink-primary">
                    {p.matchId.toUpperCase()} • Inn {((p.innings - 1) % 2) + 1} • Over {p.over}
                  </span>
                  <Badge variant="default">Called {p.bucket}</Badge>
                </div>
                {p.scored ? (
                  <div className="num flex items-center gap-2">
                    <span className="text-ink-muted">Actual: {p.actualRuns} ({p.actualBucket})</span>
                    <Badge variant={p.points === 10 ? "lime" : p.points === 3 ? "cyan" : "default"}>
                      +{p.points} pts
                    </Badge>
                  </div>
                ) : (
                  <Badge variant="amber">Pending</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
