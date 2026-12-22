"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function TeamBadge({
  shortName,
  color = "#38D9F5",
  size = "md",
  batting = false,
  className,
}: {
  shortName: string;
  color?: string;
  size?: "sm" | "md" | "lg";
  batting?: boolean;
  className?: string;
}) {
  const dims =
    size === "lg"
      ? "h-12 w-12 text-base"
      : size === "sm"
      ? "h-7 w-7 text-[11px]"
      : "h-9 w-9 text-xs";

  return (
    <div
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-md border font-display font-extrabold tracking-wider",
        dims,
        batting ? "border-accent-lime/60" : "border-line-strong",
        className
      )}
      style={{
        backgroundColor: `${color}1A`,
        color,
      }}
      aria-hidden="true"
    >
      {shortName}
      {batting ? (
        <span
          className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-bg bg-accent-lime"
          title="Currently batting"
        />
      ) : null}
    </div>
  );
}
