"use client";

import React from "react";
import { cn } from "@/lib/utils";

export function BrandLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg width="30" height="30" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0" aria-hidden="true">
        <rect x="1" y="1" width="30" height="30" rx="6" fill="#141D2B" stroke="#2C3B52" strokeWidth="1.2" />
        <rect x="10.5" y="9" width="2.2" height="15" rx="1" fill="#F4F7FB" fillOpacity="0.88" />
        <rect x="14.9" y="9" width="2.2" height="15" rx="1" fill="#F4F7FB" fillOpacity="0.88" />
        <rect x="19.3" y="9" width="2.2" height="15" rx="1" fill="#F4F7FB" fillOpacity="0.88" />
        <rect x="10.2" y="7.2" width="5.4" height="1.5" rx="0.75" fill="#38D9F5" />
        <rect x="16.4" y="7.2" width="5.4" height="1.5" rx="0.75" fill="#38D9F5" />
        <path d="M4.5 22.5L22.5 13.5" stroke="#C7F464" strokeWidth="2.1" strokeLinecap="round" />
        <circle cx="24" cy="12.5" r="4" fill="#C7F464" stroke="#080B12" strokeWidth="1.4" />
        <path d="M22.2 10.6C23.6 11.7 24.4 13.1 24.8 14.7" stroke="#080B12" strokeWidth="1" strokeLinecap="round" />
      </svg>
      {!compact ? (
        <span className="flex items-baseline gap-1.5 font-display tracking-wide leading-none">
          <span className="text-[22px] font-extrabold text-ink-primary">KRIKBUZZ</span>
          <span className="rounded bg-accent-lime px-1.5 py-0.5 text-[11px] font-extrabold tracking-widest text-bg">LIVE</span>
        </span>
      ) : null}
    </span>
  );
}
