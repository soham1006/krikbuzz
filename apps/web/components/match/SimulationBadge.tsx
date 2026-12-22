"use client";

import React from "react";
import { AlertTriangle, Clock, FlaskConical, Info } from "lucide-react";
import { DEMO_MATCH_ID, SIMULATION_DISCLAIMER, type MatchDTO } from "@krikbuzz/shared";
import { Badge, LiveDot } from "@/components/ui/primitives";
import { cn, formatIstTime } from "@/lib/utils";

export function isMatchSimulated(match: Pick<MatchDTO, "id" | "source" | "isSimulated">): boolean {
  if (match.source === "cricapi") return false;
  if (typeof match.isSimulated === "boolean") return match.isSimulated;
  return match.id === DEMO_MATCH_ID;
}

export function SimulationBadge({
  label = "DEMO SIMULATION",
  className,
}: {
  label?: string;
  className?: string;
}) {
  return (
    <Badge variant="amber" className={cn("whitespace-nowrap", className)}>
      <FlaskConical className="h-3 w-3" aria-hidden="true" />
      <span>{label}</span>
    </Badge>
  );
}

/**
 * Single authoritative match status badge.
 * Plain LIVE badge is ONLY ever rendered for verified real provider matches (`source === "cricapi"`).
 */
export function MatchStatusBadge({
  match,
  status,
  className,
}: {
  match: Pick<MatchDTO, "id" | "source" | "isSimulated" | "status" | "isDataDelayed">;
  status?: MatchDTO["status"];
  className?: string;
}) {
  const effectiveStatus = status ?? match.status;
  if (isMatchSimulated(match)) {
    const label =
      effectiveStatus === "completed"
        ? "SIMULATED • RESULT"
        : effectiveStatus === "innings_break"
          ? "SIMULATED • BREAK"
          : "DEMO SIMULATION";
    return <SimulationBadge label={label} className={className} />;
  }

  return (
    <span className={cn("inline-flex flex-wrap items-center gap-1.5", className)}>
      {effectiveStatus === "live" ? (
        <Badge variant="live">
          <LiveDot />
          <span>LIVE</span>
        </Badge>
      ) : effectiveStatus === "innings_break" ? (
        <Badge variant="cyan">
          <span>BREAK</span>
        </Badge>
      ) : effectiveStatus === "upcoming" || effectiveStatus === "scheduled" ? (
        <Badge variant="cyan">
          <Clock className="h-3 w-3" aria-hidden="true" />
          <span>UPCOMING</span>
        </Badge>
      ) : (
        <Badge variant="default">
          <span>COMPLETED</span>
        </Badge>
      )}
      {match.isDataDelayed ? (
        <Badge variant="amber">
          <AlertTriangle className="h-3 w-3" aria-hidden="true" />
          <span>DATA DELAYED</span>
        </Badge>
      ) : null}
    </span>
  );
}

export function SimulationNotice({
  text = SIMULATION_DISCLAIMER,
  className,
}: {
  text?: string;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-1.5 text-[11px] font-medium text-accent-amber",
        className
      )}
    >
      <Info className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <span>{text}</span>
    </p>
  );
}

export function LastUpdatedLabel({
  iso,
  delayed,
  className,
}: {
  iso?: string | null;
  delayed?: boolean;
  className?: string;
}) {
  if (!iso) return null;
  return (
    <span
      className={cn(
        "num inline-flex items-center gap-1 text-[11px]",
        delayed ? "text-accent-amber" : "text-ink-muted",
        className
      )}
    >
      <Clock className="h-3 w-3 shrink-0" aria-hidden="true" />
      <span>Synced {formatIstTime(iso)}</span>
      {delayed ? <span className="font-semibold">(may be delayed)</span> : null}
    </span>
  );
}
