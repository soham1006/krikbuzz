"use client";

import React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { MotionConfig } from "framer-motion";
import { Home, Radio, ShieldCheck, Target, Trophy, User, LogIn, LogOut } from "lucide-react";
import { BrandLogo } from "@/components/brand/Logo";
import { LiveDot } from "@/components/ui/primitives";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ToastProvider } from "@/hooks/useToast";
import { cn, getInitials } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/", label: "Home", icon: Home },
  { href: "/matches/demo", label: "Match Centre", icon: Radio, matchPrefix: "/matches" },
  { href: "/predictions", label: "Predictions", icon: Target },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

function Header() {
  const pathname = usePathname();
  const { user, logout, loading } = useAuth();

  return (
    <header className="sticky top-0 z-50 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1380px] items-center justify-between gap-4 px-4 py-2.5 sm:px-6">
        <Link href="/" className="shrink-0 focus-visible:outline-none">
          <BrandLogo />
        </Link>

        <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
          {NAV_ITEMS.map((item) => {
            const active = item.matchPrefix ? pathname.startsWith(item.matchPrefix) : pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  active ? "bg-bg-card text-accent-lime" : "text-ink-secondary hover:bg-bg-secondary hover:text-ink-primary"
                )}
              >
                <item.icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
          {user?.role === "admin" ? (
            <Link
              href="/admin"
              className={cn(
                "relative flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                pathname.startsWith("/admin") ? "bg-accent-cyan/15 text-accent-cyan" : "text-ink-secondary hover:bg-bg-secondary hover:text-ink-primary"
              )}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Admin</span>
            </Link>
          ) : null}
        </nav>

        <div className="flex items-center gap-2.5">
          <Link
            href="/matches/demo"
            className="hidden items-center gap-2 rounded-md border border-accent-lime/35 bg-accent-lime/10 px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-accent-lime transition hover:bg-accent-lime/15 sm:inline-flex"
          >
            <LiveDot />
            <span className="num">IND vs AUS</span>
          </Link>

          {loading ? (
            <div className="h-8 w-20 skeleton rounded-md" />
          ) : user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/profile"
                className="flex items-center gap-2 rounded-md border border-line-strong bg-bg-card px-2.5 py-1.5 text-xs font-medium text-ink-primary transition hover:border-accent-lime/40"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded bg-accent-cyan/20 text-[10px] font-bold text-accent-cyan">
                  {getInitials(user.name)}
                </span>
                <span className="hidden max-w-[110px] truncate sm:inline">{user.name}</span>
              </Link>
              <button
                onClick={logout}
                aria-label="Sign out"
                title="Sign out"
                className="flex h-8 w-8 items-center justify-center rounded-md border border-line text-ink-secondary transition hover:border-accent-wicket/40 hover:text-accent-wicket"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Link
                href="/login"
                className="inline-flex h-8 items-center gap-1.5 rounded-md border border-line-strong bg-bg-card px-3 text-xs font-medium text-ink-primary transition hover:bg-bg-elevated"
              >
                <LogIn className="h-3.5 w-3.5" />
                <span>Log in</span>
              </Link>
              <Link
                href="/signup"
                className="hidden h-8 items-center rounded-md bg-accent-lime px-3 text-xs font-semibold text-bg transition hover:bg-[#d5ff78] sm:inline-flex"
              >
                Join free
              </Link>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}

function MobileBottomNav() {
  const pathname = usePathname();
  const { user } = useAuth();
  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/matches/demo", label: "Live", icon: Radio, matchPrefix: "/matches" },
    { href: "/predictions", label: "Predict", icon: Target },
    { href: "/leaderboard", label: "Ranks", icon: Trophy },
    { href: user ? "/profile" : "/login", label: user ? "Profile" : "Login", icon: User },
  ];
  return (
    <nav aria-label="Mobile navigation" className="fixed bottom-0 left-0 right-0 z-50 border-t border-line bg-bg/95 backdrop-blur-md md:hidden">
      <div className="grid grid-cols-5">
        {items.map((item) => {
          const active = item.matchPrefix ? pathname.startsWith(item.matchPrefix) : pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn("flex flex-col items-center justify-center gap-1 py-2.5 text-[10px] font-medium transition-colors", active ? "text-accent-lime" : "text-ink-muted hover:text-ink-primary")}
            >
              <item.icon className="h-4 w-4" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}

function Footer() {
  return (
    <footer className="mt-14 hidden border-t border-line bg-bg-secondary/60 md:block">
      <div className="mx-auto flex max-w-[1380px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-ink-muted">
        <div className="flex items-center gap-3">
          <BrandLogo />
          <span className="text-line-strong">|</span>
          <span>Every Ball. Every Moment. Every Fan.</span>
        </div>
        <div className="flex items-center gap-5">
          <Link href="/matches/demo" className="hover:text-ink-primary">Match Centre</Link>
          <Link href="/predictions" className="hover:text-ink-primary">Predictions</Link>
          <Link href="/leaderboard" className="hover:text-ink-primary">Leaderboard</Link>
          <Link href="/admin" className="hover:text-ink-primary">Admin Console</Link>
        </div>
      </div>
    </footer>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <MotionConfig reducedMotion="user">
      <AuthProvider>
        <ToastProvider>
          <div className="flex min-h-screen flex-col">
            <Header />
            <main className="flex-1 pb-20 md:pb-8">{children}</main>
            <Footer />
            <MobileBottomNav />
          </div>
        </ToastProvider>
      </AuthProvider>
    </MotionConfig>
  );
}
