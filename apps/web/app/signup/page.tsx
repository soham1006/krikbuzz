"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, EyeOff, UserPlus } from "lucide-react";
import { Button, Card, Input } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { ApiError } from "@/lib/api";

export default function SignupPage() {
  const router = useRouter();
  const { signup } = useAuth();
  const { toast } = useToast();

  const [name, setName] = useState("");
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
      const user = await signup(name, email, password);
      toast({
        kind: "success",
        title: `Welcome to Krikbuzz Live, ${user.name}!`,
        description: "Your fan account is ready.",
      });
      router.push("/matches/demo");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create account.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-md flex-col justify-center px-4 py-14 sm:px-6">
      <Card className="p-6 sm:p-8">
        <div className="mb-6">
          <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
            Create Account
          </h1>
          <p className="mt-1 text-xs text-ink-secondary">
            Join thousands of cricket fans predicting overs and reacting live.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="signup-name" className="block text-xs font-semibold text-ink-primary">
              Full name
            </label>
            <Input
              id="signup-name"
              name="name"
              type="text"
              autoComplete="name"
              enterKeyHint="next"
              minLength={2}
              maxLength={60}
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Cricket Fan"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-xs font-semibold text-ink-primary">
              Email address
            </label>
            <Input
              id="signup-email"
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
              <label htmlFor="signup-password" className="block text-xs font-semibold text-ink-primary">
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
            <p id="signup-password-hint" className="text-[11px] text-ink-muted">
              At least 6 characters.
            </p>
            <Input
              id="signup-password"
              name="password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              aria-describedby="signup-password-hint"
              enterKeyHint="done"
              minLength={6}
              maxLength={128}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Create a secure password"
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
            <UserPlus className="h-4 w-4" aria-hidden="true" />
            {submitting ? "Creating account..." : "Create Account"}
          </Button>
        </form>

        <p className="mt-5 text-center text-xs text-ink-secondary">
          Already have an account?{" "}
          <Link href="/login" className="font-semibold text-accent-lime hover:underline">
            Sign in
          </Link>
        </p>
      </Card>
    </div>
  );
}
