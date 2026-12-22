"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Bot, Database, Send, Sparkles } from "lucide-react";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { api, ApiError } from "@/lib/api";

interface QaEntry {
  id: string;
  question: string;
  answer: string;
  aiPowered: boolean;
  sources: string[];
}

const SUGGESTED_QUESTIONS = [
  "Who is the top scorer?",
  "How many wickets have fallen?",
  "What is the current run rate?",
  "What happened in the last over?",
  "Who is bowling currently?",
  "How many sixes have been hit?",
];

export function AskMatchTab({
  matchId,
  hasBallByBall = true,
  isSimulated = false,
}: {
  matchId: string;
  hasBallByBall?: boolean;
  isSimulated?: boolean;
}) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QaEntry[]>([]);
  const [error, setError] = useState<string | null>(null);

  const ask = async (q: string) => {
    const clean = q.trim();
    if (!clean || loading) return;
    setLoading(true);
    setError(null);
    try {
      const res = await api.askMatch(matchId, clean);
      setHistory((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          question: clean,
          answer: res.answer,
          aiPowered: res.aiPowered,
          sources: res.sources,
        },
      ]);
      setQuestion("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to query match analyst.");
    } finally {
      setLoading(false);
    }
  };

  const suggestions =
    !hasBallByBall && !isSimulated
      ? [
          "What is the current score?",
          "What is the match status?",
          "Where is this match being played?",
          "Who is playing in this match?",
          "What format is this match?",
          "Who is the top scorer?",
        ]
      : SUGGESTED_QUESTIONS;

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-accent-lime" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Ask the Match AI</h2>
        </div>
        <Badge variant="live">
          <Database className="h-3 w-3" aria-hidden="true" />
          Grounded in PostgreSQL
        </Badge>
      </div>

      <div className="space-y-4 p-4">
        <div>
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Suggested Questions
          </p>
          <div className="flex flex-wrap gap-1.5">
            {suggestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={loading}
                onClick={() => void ask(q)}
                className="rounded-md border border-line-strong bg-bg-secondary px-2.5 py-1.5 text-xs text-ink-secondary transition hover:border-accent-lime/50 hover:text-ink-primary disabled:opacity-50"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-[240px] max-h-[360px] space-y-3 overflow-y-auto rounded-md border border-line bg-bg-secondary/60 p-3.5">
          {history.length === 0 && !loading ? (
            <div className="flex h-48 flex-col items-center justify-center text-center">
              <div className="mb-2 flex h-10 w-10 items-center justify-center rounded-md border border-accent-lime/35 bg-accent-lime/10 text-accent-lime">
                <Sparkles className="h-5 w-5" aria-hidden="true" />
              </div>
              <p className="text-sm font-medium text-ink-primary">Ask anything about live match stats</p>
              <p className="mt-1 max-w-sm text-xs text-ink-secondary">
                {!hasBallByBall && !isSimulated
                  ? "This international fixture has scoreboard-level summary data only. Ask about score, status, teams, format, or venue — detailed ball-by-ball questions are honestly declined."
                  : "Every response is computed from verified ball-by-ball records before being phrased by Gemini."}
              </p>
            </div>
          ) : null}

          {history.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              className="space-y-2"
            >
              <div className="flex justify-end">
                <div className="max-w-[85%] rounded-md border border-accent-cyan/30 bg-accent-cyan/10 px-3 py-2 text-xs font-medium text-ink-primary">
                  {item.question}
                </div>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-accent-lime/40 bg-accent-lime/15 text-accent-lime">
                  <Bot className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="flex-1 rounded-md border border-line-strong bg-bg-card px-3.5 py-2.5">
                  <p className="text-sm leading-relaxed text-ink-primary">{item.answer}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                    <Badge variant={item.aiPowered ? "lime" : "default"} className="text-[10px]">
                      {item.aiPowered ? "Gemini Grounded" : "Verified Stat Engine"}
                    </Badge>
                    {item.sources.map((src) => (
                      <span
                        key={src}
                        className="rounded border border-line bg-bg-secondary px-1.5 py-0.5 text-[10px] text-ink-muted"
                      >
                        {src}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          ))}

          {loading ? (
            <div className="flex items-center gap-2.5 text-xs text-ink-secondary">
              <span className="flex h-7 w-7 items-center justify-center rounded-md border border-accent-lime/40 bg-accent-lime/15 text-accent-lime">
                <Bot className="h-4 w-4 animate-pulse" aria-hidden="true" />
              </span>
              <span className="rounded-md border border-line bg-bg-card px-3 py-2">
                Querying match ledger and generating grounded answer...
              </span>
            </div>
          ) : null}
        </div>

        {error ? (
          <p role="alert" className="text-xs text-accent-wicket">
            {error}
          </p>
        ) : null}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            void ask(question);
          }}
          className="flex items-center gap-2"
        >
          <label htmlFor={`ask-input-${matchId}`} className="sr-only">
            Ask a question about the match
          </label>
          <Input
            id={`ask-input-${matchId}`}
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g. How many runs has the current batter scored?"
            maxLength={300}
            disabled={loading}
          />
          <Button type="submit" variant="primary" disabled={loading || question.trim().length < 2}>
            <Send className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Ask</span>
          </Button>
        </form>
      </div>
    </Card>
  );
}
