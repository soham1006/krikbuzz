"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, LogIn } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/lib/api";

export default function LoginPage() {
  const router = useRouter();
  const { login } = useAuth();
  const { toast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const user = await login(email, password);
      toast({
        kind: "success",
        title: `Welcome back, ${user.name}`,
        description: "You are signed in for live predictions and fan chat.",
      });
      router.push(user.role === "admin" ? "/admin" : "/matches/demo");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Invalid email or password.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
      <Card className="p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
            Sign in
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Access live over predictions, fan chat, and your leaderboard profile.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold text-ink-primary">
              Email address
            </label>
            <Input
              id="login-email"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoCapitalize="none"
              enterKeyHint="next"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="fan@example.com"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="login-password" className="block text-xs font-semibold text-ink-primary">
                Password
              </label>
              <button
                type="button"
                aria-pressed={showPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                onClick={() => setShowPassword((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-secondary hover:text-ink-primary"
              >
                {showPassword ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Hide
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Show
                  </>
                )}
              </button>
            </div>
            <Input
              id="login-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              enterKeyHint="done"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
            />
          </div>

          {error ? (
            <div
              role="alert"
              className="rounded-md border border-accent-wicket/50 bg-accent-wicket/15 px-3 py-2 text-xs text-accent-wicket"
            >
              {error}
            </div>
          ) : null}

          <Button type="submit" variant="primary" className="w-full" disabled={submitting}>
            <LogIn className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Signing in..." : "Sign In"}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-ink-secondary">
          New to Krikbuzz Live?{" "}
          <Link href="/signup" className="font-semibold text-accent-lime hover:underline">
            Create a fan account
          </Link>
        </p>
      </Card>
    </div>
  );
}
