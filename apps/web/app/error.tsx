"use client";

import React from "react";
import Link from "next/link";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button, Card } from "@/components/ui/primitives";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <Card className="p-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-accent-wicket/40 bg-accent-wicket/15 text-accent-wicket">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-display text-2xl font-extrabold uppercase tracking-wide text-ink-primary">
          Something went wrong
        </h1>
        <p className="mt-2 text-xs text-ink-secondary">
          {error.message || "An unexpected client error occurred while rendering this view."}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button type="button" variant="primary" size="sm" onClick={reset}>
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            Try Again
          </Button>
          <Link
            href="/"
            className="inline-flex h-8 items-center rounded-md border border-line-strong bg-bg-secondary px-3 text-xs font-semibold text-ink-primary hover:bg-bg-elevated"
          >
            Go Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
