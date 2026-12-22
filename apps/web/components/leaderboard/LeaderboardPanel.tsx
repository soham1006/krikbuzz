"use client";

import React from "react";
import { motion } from "framer-motion";
import { Trophy } from "lucide-react";
import type { LeaderboardEntry } from "@krikbuzz/shared";
import { EmptyState } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { cn, getInitials } from "@/lib/utils";

export function LeaderboardPanel({ entries, limit }: { entries: LeaderboardEntry[]; limit?: number }) {
  const { user } = useAuth();
  const visible = limit ? entries.slice(0, limit) : entries;
  if (visible.length === 0) {
    return <EmptyState icon={<Trophy className="h-5 w-5" />} title="No rankings yet" description="Predict runs in the upcoming over to claim the top spot on the live leaderboard." />;
  }
  return (
    <div className="space-y-1.5">
      {visible.map((entry) => {
        const isMe = user?.id === entry.userId;
        const rankTone = entry.rank === 1 ? "bg-accent-lime text-bg font-extrabold" : entry.rank === 2 ? "bg-accent-cyan/25 text-accent-cyan font-bold" : entry.rank === 3 ? "bg-accent-amber/25 text-accent-amber font-bold" : "bg-bg-elevated text-ink-secondary font-semibold";
        return (
          <motion.div
            key={entry.userId} layout transition={{ type: "spring", stiffness: 360, damping: 32 }}
            className={cn("flex items-center justify-between gap-3 rounded-md border px-3 py-2.5", isMe ? "border-accent-lime/45 bg-accent-lime/[0.08]" : "border-line bg-bg-secondary/75")}
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={cn("num flex h-6 w-6 shrink-0 items-center justify-center rounded text-[11px]", rankTone)}>{entry.rank}</span>
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded bg-bg-elevated text-[10px] font-bold text-ink-primary">{getInitials(entry.name)}</span>
              <div className="min-w-0">
                <p className="truncate text-xs font-semibold text-ink-primary">
                  {entry.name}{isMe ? <span className="ml-1.5 text-[10px] font-bold text-accent-lime">(You)</span> : null}
                </p>
                <p className="num text-[10px] text-ink-muted">{entry.correctPredictions} exact • {entry.accuracy}% acc</p>
              </div>
            </div>
            <div className="text-right">
              <p className="num font-display text-xl font-extrabold leading-none text-accent-lime">{entry.totalPoints}</p>
              <p className="text-[9px] font-semibold uppercase tracking-wider text-ink-muted">pts</p>
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
