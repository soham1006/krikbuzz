"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Award, Medal, Trophy } from "lucide-react";
import type { LeaderboardEntry } from "@krikbuzz/shared";
import { Card, EmptyState, Skeleton } from "@/components/ui/primitives";
import { cn, getInitials } from "@/lib/utils";

export function LeaderboardWidget({
  entries,
  loading,
  currentUserId,
  compact = false,
}: {
  entries: LeaderboardEntry[];
  loading?: boolean;
  currentUserId?: string;
  compact?: boolean;
}) {
  if (loading) {
    return (
      <Card className="p-4">
        <div className="space-y-3">
          <Skeleton className="h-5 w-36" />
          {[1, 2, 3, 4].map((i) => (
            <Skeleton key={i} className="h-11 w-full" />
          ))}
        </div>
      </Card>
    );
  }

  if (entries.length === 0) {
    return (
      <EmptyState
        icon={<Trophy className="h-5 w-5" aria-hidden="true" />}
        title="No leaderboard entries yet"
        description="Predict the next over to earn points and claim the top rank."
      />
    );
  }

  const displayed = compact ? entries.slice(0, 6) : entries;

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-accent-lime" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Live Fan Standings</h2>
        </div>
        <span className="text-[11px] font-medium text-ink-muted">10 pts exact • 3 pts close</span>
      </div>

      <div className="divide-y divide-line">
        <AnimatePresence initial={false}>
          {displayed.map((entry) => {
            const isSelf = currentUserId && entry.userId === currentUserId;
            return (
              <motion.div
                key={entry.userId}
                layout
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ type: "spring", stiffness: 360, damping: 30 }}
                className={cn(
                  "flex items-center justify-between gap-3 px-4 py-2.5 text-sm",
                  isSelf ? "bg-accent-lime/8" : "hover:bg-bg-secondary/60"
                )}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={cn(
                      "num flex h-6 w-6 shrink-0 items-center justify-center rounded font-mono text-xs font-bold",
                      entry.rank === 1
                        ? "bg-accent-lime text-bg"
                        : entry.rank === 2
                          ? "bg-accent-cyan/20 text-accent-cyan"
                          : entry.rank === 3
                            ? "bg-accent-amber/20 text-accent-amber"
                            : "bg-bg-elevated text-ink-secondary"
                    )}
                  >
                    {entry.rank <= 3 ? (
                      entry.rank === 1 ? (
                        <Medal className="h-3.5 w-3.5" aria-hidden="true" />
                      ) : (
                        entry.rank
                      )
                    ) : (
                      entry.rank
                    )}
                  </span>

                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded border border-line-strong bg-bg-secondary text-[11px] font-bold text-ink-secondary">
                    {getInitials(entry.name)}
                  </span>

                  <div className="min-w-0">
                    <p className="truncate font-medium text-ink-primary">
                      {entry.name}
                      {isSelf ? (
                        <span className="ml-1.5 text-[11px] font-semibold text-accent-lime">(You)</span>
                      ) : null}
                    </p>
                    <p className="num text-[11px] text-ink-muted">
                      {entry.correctPredictions}/{entry.totalPredictions} exact • {entry.accuracy}% acc
                    </p>
                  </div>
                </div>

                <div className="num shrink-0 text-right">
                  <span className="inline-flex items-center gap-1 font-display text-lg font-bold text-accent-lime">
                    {entry.totalPoints}
                  </span>
                  <span className="ml-1 text-[11px] text-ink-muted">pts</span>
                </div>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
      {entries.length > displayed.length ? (
        <div className="border-t border-line bg-bg-secondary/50 px-4 py-2 text-center text-xs text-ink-secondary">
          <Award className="mr-1 inline h-3.5 w-3.5 text-accent-cyan" aria-hidden="true" />
          Showing top {displayed.length} of {entries.length} predictors
        </div>
      ) : null}
    </Card>
  );
}
