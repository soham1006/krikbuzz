import React from "react";
import Link from "next/link";
import { Radio } from "lucide-react";
import { Card } from "@/components/ui/primitives";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-lg px-4 py-16 sm:px-6">
      <Card className="p-6 text-center">
        <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-md border border-line-strong bg-bg-secondary text-accent-lime">
          <Radio className="h-5 w-5" aria-hidden="true" />
        </div>
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide text-ink-primary">
          Page Not Found
        </h1>
        <p className="mt-2 text-xs text-ink-secondary">
          The match or page you requested could not be found. Jump back to the live Match Centre.
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Link
            href="/matches/demo"
            className="inline-flex h-9 items-center rounded-md bg-accent-lime px-4 text-xs font-bold text-bg"
          >
            Open Live Demo Match
          </Link>
          <Link
            href="/"
            className="inline-flex h-9 items-center rounded-md border border-line-strong bg-bg-secondary px-4 text-xs font-semibold text-ink-primary"
          >
            Home
          </Link>
        </div>
      </Card>
    </div>
  );
}
