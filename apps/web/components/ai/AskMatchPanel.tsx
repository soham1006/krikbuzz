"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import { Bot, Database, Send, Sparkles, User } from "lucide-react";
import { api, ApiError } from "@/lib/api";
import { Button, Input } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

interface QaEntry { id: string; role: "user" | "assistant"; text: string; aiPowered?: boolean; sources?: string[]; error?: boolean; }

const SUGGESTED = [
  "Who is the top scorer?",
  "How many wickets have fallen?",
  "What is the current run rate?",
  "How many sixes have been hit?",
  "What happened in the last over?",
  "Who is bowling currently?",
];

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<QaEntry[]>([
    {
      id: "welcome",
      role: "assistant",
      text: "Ask me anything about this live match. Every number I give is pulled directly from PostgreSQL match records — never guessed.",
      aiPowered: false,
      sources: ["Verified DB ledger"],
    },
  ]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setQuestion("");
    setLoading(true);
    setHistory((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", text: trimmed }]);
    try {
      const res = await api.askMatch(matchId, trimmed);
      setHistory((prev) => [...prev, { id: `a-${Date.now()}`, role: "assistant", text: res.answer, aiPowered: res.aiPowered, sources: res.sources }]);
    } catch (err) {
      setHistory((prev) => [...prev, { id: `e-${Date.now()}`, role: "assistant", text: err instanceof ApiError ? err.message : "Failed to query match data.", error: true }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex h-[520px] flex-col rounded-md border border-line bg-bg-secondary/80">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2"><Sparkles className="h-4 w-4 text-accent-lime" /><h3 className="text-xs font-semibold uppercase tracking-wider text-ink-primary">Ask the Match</h3></div>
        <span className="inline-flex items-center gap-1 rounded border border-accent-cyan/30 bg-accent-cyan/10 px-2 py-0.5 text-[10px] font-semibold text-accent-cyan"><Database className="h-3 w-3" /> Grounded</span>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-line bg-bg-card/50 px-3.5 py-2.5">
        {SUGGESTED.map((q) => (
          <button key={q} type="button" disabled={loading} onClick={() => void ask(q)} className="rounded border border-line-strong bg-bg-secondary px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition hover:border-accent-lime/50 hover:text-accent-lime disabled:opacity-50">
            {q}
          </button>
        ))}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-3.5">
        {history.map((item) => (
          <motion.div key={item.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className={cn("flex items-start gap-2.5", item.role === "user" && "flex-row-reverse")}>
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded border", item.role === "assistant" ? "border-accent-lime/40 bg-accent-lime/15 text-accent-lime" : "border-line-strong bg-bg-elevated text-ink-primary")}>
              {item.role === "assistant" ? <Bot className="h-3.5 w-3.5" /> : <User className="h-3.5 w-3.5" />}
            </span>
            <div className={cn("max-w-[82%] rounded-md border px-3.5 py-2.5 text-xs leading-relaxed", item.role === "user" ? "border-accent-cyan/35 bg-accent-cyan/10 text-ink-primary" : item.error ? "border-accent-wicket/40 bg-accent-wicket/10 text-accent-wicket" : "border-line bg-bg-card text-ink-primary/95")}>
              <p>{item.text}</p>
              {item.role === "assistant" && item.sources && item.sources.length > 0 ? (
                <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line pt-1.5 text-[10px] text-ink-muted">
                  <span>Sources: {item.sources.join(", ")}</span>
                  {item.aiPowered ? <span className="text-accent-cyan">• Gemini</span> : <span className="text-accent-lime">• Exact DB readout</span>}
                </div>
              ) : null}
            </div>
          </motion.div>
        ))}
        {loading ? (
          <div className="flex items-center gap-2.5">
            <span className="flex h-7 w-7 items-center justify-center rounded border border-accent-lime/40 bg-accent-lime/15 text-accent-lime"><Bot className="h-3.5 w-3.5" /></span>
            <div className="flex items-center gap-1.5 rounded-md border border-line bg-bg-card px-3.5 py-3">
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-lime [animation-delay:-0.2s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-lime [animation-delay:-0.1s]" />
              <span className="h-1.5 w-1.5 animate-bounce rounded-full bg-accent-lime" />
            </div>
          </div>
        ) : null}
      </div>

      <form onSubmit={(e) => { e.preventDefault(); void ask(question); }} className="flex items-center gap-2 border-t border-line bg-bg-card/80 p-3">
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} placeholder="Ask about top scorer, run rate, last over..." disabled={loading} aria-label="Ask a question about the match" />
        <Button type="submit" disabled={loading || !question.trim()} aria-label="Ask AI"><Send className="h-4 w-4" /></Button>
      </form>
    </div>
  );
}
