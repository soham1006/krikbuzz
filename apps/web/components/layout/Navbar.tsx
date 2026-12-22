"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import {
  Activity,
  FlaskConical,
  Home,
  LogIn,
  Radio,
  ShieldCheck,
  Target,
  Trophy,
  User,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/Logo";
import { useAuth } from "@/hooks/useAuth";
import { cn, getInitials } from "@/lib/utils";

const PRIMARY_LINKS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/matches", label: "Matches", icon: Radio },
  { href: "/matches/demo", label: "Match Centre", icon: Activity },
  { href: "/predictions", label: "Predictions", icon: Target },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, loading } = useAuth();

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    if (href === "/matches") return pathname === "/matches";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <>
      <header className="sticky top-0 z-50 border-b border-line bg-bg/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-6">
            <Link href="/" className="shrink-0 focus-visible:rounded-md" aria-label="Krikbuzz Live Home">
              <BrandLogo />
            </Link>

            <nav aria-label="Primary" className="hidden items-center gap-1 md:flex">
              {PRIMARY_LINKS.map((item) => {
                const active = isActive(item.href);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "relative rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                      active ? "text-ink-primary" : "text-ink-secondary hover:text-ink-primary"
                    )}
                    aria-current={active ? "page" : undefined}
                  >
                    {active ? (
                      <motion.span
                        layoutId="desktop-nav-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 32 }}
                        className="absolute inset-0 -z-10 rounded-md border border-line-strong bg-bg-card"
                      />
                    ) : null}
                    {item.label}
                  </Link>
                );
              })}
              {user?.role === "admin" ? (
                <Link
                  href="/admin"
                  className={cn(
                    "relative inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                    isActive("/admin") ? "text-accent-cyan" : "text-ink-secondary hover:text-accent-cyan"
                  )}
                  aria-current={isActive("/admin") ? "page" : undefined}
                >
                  {isActive("/admin") ? (
                    <motion.span
                      layoutId="desktop-nav-pill"
                      transition={{ type: "spring", stiffness: 380, damping: 32 }}
                      className="absolute inset-0 -z-10 rounded-md border border-accent-cyan/40 bg-accent-cyan/10"
                    />
                  ) : null}
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Admin
                </Link>
              ) : null}
            </nav>
          </div>

          <div className="flex items-center gap-2.5">
            <Link
              href="/matches/demo"
              title="Simulated match data — not an actual live fixture."
              className="hidden items-center gap-1.5 rounded-md border border-accent-amber/40 bg-accent-amber/10 px-2.5 py-1 text-xs font-semibold tracking-wide text-accent-amber transition hover:bg-accent-amber/20 sm:inline-flex"
            >
              <FlaskConical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>DEMO: IND vs AUS</span>
            </Link>

            {loading ? (
              <div className="h-8 w-24 animate-pulse rounded-md bg-bg-card" aria-hidden="true" />
            ) : user ? (
              <Link
                href="/profile"
                className={cn(
                  "inline-flex items-center gap-2 rounded-md border px-2.5 py-1.5 text-xs font-medium transition",
                  isActive("/profile")
                    ? "border-accent-lime/50 bg-bg-card text-ink-primary"
                    : "border-line-strong bg-bg-secondary text-ink-primary hover:border-ink-muted"
                )}
              >
                <span className="flex h-5 w-5 items-center justify-center rounded bg-accent-lime/20 text-[10px] font-bold text-accent-lime">
                  {getInitials(user.name)}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
                {user.role === "admin" ? (
                  <span className="rounded bg-accent-cyan/15 px-1 py-0.5 text-[10px] font-bold uppercase text-accent-cyan">
                    ADM
                  </span>
                ) : null}
              </Link>
            ) : (
              <div className="flex items-center gap-2">
                <Link
                  href="/login"
                  className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-bg-secondary px-3 text-xs font-semibold text-ink-primary transition hover:bg-bg-elevated"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sign in</span>
                </Link>
                <Link
                  href="/signup"
                  className="hidden h-8 items-center rounded-md bg-accent-lime px-3 text-xs font-semibold text-bg transition hover:bg-[#d5ff78] sm:inline-flex"
                >
                  Join Free
                </Link>
              </div>
            )}
          </div>
        </div>
      </header>

      <nav
        aria-label="Mobile bottom"
        className="fixed inset-x-0 bottom-0 z-50 border-t border-line bg-bg/95 backdrop-blur-md md:hidden"
      >
        <div className="grid grid-cols-5">
          {[
            { href: "/", label: "Home", icon: Home },
            { href: "/matches/demo", label: "Demo", icon: Activity },
            { href: "/predictions", label: "Predict", icon: Target },
            { href: "/leaderboard", label: "Ranks", icon: Trophy },
            { href: user ? "/profile" : "/login", label: user ? "Profile" : "Sign in", icon: User },
          ].map((item) => {
            const active = isActive(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex min-h-[52px] flex-col items-center justify-center gap-1 px-1 text-[11px] font-medium transition-colors",
                  active ? "text-accent-lime" : "text-ink-secondary hover:text-ink-primary"
                )}
                aria-current={active ? "page" : undefined}
              >
                <Icon className="h-4 w-4" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </>
  );
}

export function Footer() {
  return (
    <footer className="border-t border-line bg-bg-secondary/70">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 text-xs text-ink-secondary sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <BrandLogo />
          <span className="text-ink-muted">•</span>
          <span>Every Ball. Every Moment. Every Fan.</span>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <Link href="/matches/demo" className="transition hover:text-ink-primary">
            Match Centre
          </Link>
          <Link href="/predictions" className="transition hover:text-ink-primary">
            Predictions
          </Link>
          <Link href="/leaderboard" className="transition hover:text-ink-primary">
            Leaderboard
          </Link>
          <Link href="/matches" className="transition hover:text-ink-primary">
            Matches
          </Link>
        </div>
      </div>
    </footer>
  );
}
