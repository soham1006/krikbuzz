"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { MessageSquare, Send, ShieldAlert } from "lucide-react";
import type { ChatMessageDTO } from "@krikbuzz/shared";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/useToast";
import { Button, EmptyState, Input } from "@/components/ui/primitives";
import { cn, formatTime, getInitials } from "@/lib/utils";

export function FanChatPanel({ matchId, messages, onMessageSent }: { matchId: string; messages: ChatMessageDTO[]; onMessageSent: (msg: ChatMessageDTO) => void }) {
  const { user } = useAuth();
  const { toast } = useToast();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed || !user || sending) return;
    setSending(true);
    setErrorBanner(null);
    try {
      const res = await api.sendChat(matchId, trimmed);
      onMessageSent(res.message);
      setText("");
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : "Failed to send message";
      setErrorBanner(msg);
      toast({ kind: "error", title: err instanceof ApiError && err.status === 422 ? "Message blocked" : "Chat error", description: msg });
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="flex h-[520px] flex-col rounded-md border border-line bg-bg-secondary/80">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <div className="flex items-center gap-2"><MessageSquare className="h-4 w-4 text-accent-cyan" /><h3 className="text-xs font-semibold uppercase tracking-wider text-ink-primary">Live Fan Chat</h3></div>
        <span className="text-[10px] font-medium text-ink-muted">AI moderated • 5 msgs / 10s</span>
      </div>

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
        {messages.length === 0 ? (
          <EmptyState icon={<MessageSquare className="h-5 w-5" />} title="Start the match conversation" description="React to the latest boundary, call your prediction, and chat with fans watching live." />
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const isMe = user?.id === m.userId;
              return (
                <motion.div key={m.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }} className={cn("flex items-start gap-2.5", isMe && "flex-row-reverse")}>
                  <span className={cn("mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded text-[10px] font-bold", m.userRole === "admin" ? "bg-accent-cyan/25 text-accent-cyan" : isMe ? "bg-accent-lime text-bg" : "bg-bg-elevated text-ink-primary")}>
                    {getInitials(m.userName)}
                  </span>
                  <div className={cn("max-w-[78%] rounded-md border px-3 py-2", isMe ? "border-accent-lime/35 bg-accent-lime/10" : "border-line bg-bg-card")}>
                    <div className={cn("flex items-center gap-2 text-[10px]", isMe && "flex-row-reverse")}>
                      <span className="font-semibold text-ink-primary">{m.userName}</span>
                      {m.userRole === "admin" ? <span className="rounded bg-accent-cyan/20 px-1 text-[9px] font-bold uppercase text-accent-cyan">Admin</span> : null}
                      <span className="num text-ink-muted">{formatTime(m.createdAt)}</span>
                    </div>
                    <p className="mt-1 break-words text-xs leading-relaxed text-ink-primary/95">{m.text.replace(/&lt;/g, "<").replace(/&gt;/g, ">")}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
        <div ref={endRef} />
      </div>

      {errorBanner ? (
        <div className="flex items-center gap-2 border-t border-accent-wicket/30 bg-accent-wicket/10 px-3.5 py-2 text-xs text-accent-wicket">
          <ShieldAlert className="h-3.5 w-3.5 shrink-0" /><span>{errorBanner}</span>
        </div>
      ) : null}

      <div className="border-t border-line bg-bg-card/80 p-3">
        {user ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <Input value={text} onChange={(e) => setText(e.target.value)} placeholder="React to the latest ball..." maxLength={400} disabled={sending} aria-label="Chat message" />
            <Button type="submit" size="md" disabled={sending || !text.trim()} aria-label="Send message"><Send className="h-4 w-4" /></Button>
          </form>
        ) : (
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-ink-secondary">Sign in to join the live match conversation.</p>
            <Link href="/login" className="inline-flex h-8 items-center rounded-md bg-accent-lime px-3 text-xs font-semibold text-bg hover:bg-[#d5ff78]">Log in</Link>
          </div>
        )}
      </div>
    </div>
  );
}
