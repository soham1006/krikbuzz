"use client";

import React from "react";
import { formatBallChip, type BallDTO } from "@krikbuzz/shared";
import { cn } from "@/lib/utils";

export function BallChip({
  ball,
  size = "md",
  className,
}: {
  ball: Pick<BallDTO, "runs" | "extras" | "extrasType" | "isWicket">;
  size?: "sm" | "md";
  className?: string;
}) {
  const label = formatBallChip(ball);

  let style = "border-line-strong bg-bg-elevated text-ink-secondary";
  if (ball.isWicket) {
    style = "border-accent-wicket/60 bg-accent-wicket/20 text-accent-wicket font-bold";
  } else if (ball.runs === 6) {
    style = "border-accent-lime/70 bg-accent-lime text-bg font-extrabold";
  } else if (ball.runs === 4) {
    style = "border-accent-cyan/60 bg-accent-cyan/20 text-accent-cyan font-bold";
  } else if (ball.extrasType === "wide" || ball.extrasType === "noball") {
    style = "border-accent-amber/50 bg-accent-amber/15 text-accent-amber font-semibold";
  } else if (ball.runs > 0) {
    style = "border-line-strong bg-bg-elevated text-ink-primary font-semibold";
  }

  return (
    <span
      className={cn(
        "num inline-flex shrink-0 items-center justify-center rounded border font-mono leading-none",
        size === "sm" ? "h-6 min-w-[24px] px-1 text-[11px]" : "h-7 min-w-[28px] px-1.5 text-xs",
        style,
        className
      )}
    >
      {label}
    </span>
  );
}
