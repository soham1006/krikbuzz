"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, MessageCircle, Send, ShieldCheck } from "lucide-react";
import type { ChatMessageDTO } from "@krikbuzz/shared";
import { Badge, Button, Card, EmptyState, Input } from "@/components/ui/primitives";
import { useAuth } from "@/hooks/useAuth";
import { api, ApiError } from "@/lib/api";
import { cn, formatTime, getInitials } from "@/lib/utils";

export function FanChatTab({
  matchId,
  messages,
  onMessagePosted,
}: {
  matchId: string;
  messages: ChatMessageDTO[];
  onMessagePosted: (msg: ChatMessageDTO) => void;
}) {
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || sending) return;
    const trimmed = text.trim();
    if (!trimmed) return;

    setSending(true);
    setErrorMsg(null);
    try {
      const res = await api.sendChat(matchId, trimmed);
      onMessagePosted(res.message);
      setText("");
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : "Unable to send message right now.";
      setErrorMsg(msg);
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="flex flex-col overflow-hidden">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <MessageCircle className="h-4 w-4 text-accent-cyan" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-ink-primary">Live Fan Room</h2>
        </div>
        <Badge variant="cyan">
          <ShieldCheck className="h-3 w-3" aria-hidden="true" />
          AI Moderated
        </Badge>
      </div>

      <div ref={listRef} className="h-[380px] space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <EmptyState
            icon={<MessageCircle className="h-5 w-5" aria-hidden="true" />}
            title="Start the match conversation"
            description="Share your live reaction to every boundary and wicket."
          />
        ) : (
          <AnimatePresence initial={false}>
            {messages.map((m) => {
              const isOwn = user?.id === m.userId;
              return (
                <motion.div
                  key={m.id}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18 }}
                  className={cn("flex items-start gap-2.5", isOwn && "flex-row-reverse")}
                >
                  <span
                    className={cn(
                      "flex h-7 w-7 shrink-0 items-center justify-center rounded border text-[11px] font-bold",
                      m.userRole === "admin"
                        ? "border-accent-cyan/50 bg-accent-cyan/15 text-accent-cyan"
                        : isOwn
                          ? "border-accent-lime/50 bg-accent-lime/15 text-accent-lime"
                          : "border-line-strong bg-bg-secondary text-ink-secondary"
                    )}
                  >
                    {getInitials(m.userName)}
                  </span>

                  <div
                    className={cn(
                      "max-w-[78%] rounded-md border px-3 py-2 text-sm",
                      isOwn
                        ? "border-accent-lime/35 bg-accent-lime/10 text-ink-primary"
                        : "border-line bg-bg-secondary text-ink-primary"
                    )}
                  >
                    <div className="mb-1 flex items-center gap-2 text-[11px]">
                      <span className="font-semibold text-ink-primary">{m.userName}</span>
                      {m.userRole === "admin" ? (
                        <span className="rounded bg-accent-cyan/20 px-1 py-0.2 text-[9px] font-bold uppercase text-accent-cyan">
                          MOD
                        </span>
                      ) : null}
                      <span className="num text-ink-muted">{formatTime(m.createdAt)}</span>
                    </div>
                    <p className="break-words text-xs leading-relaxed text-ink-primary">{m.text}</p>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="mx-4 mb-2 flex items-start gap-2 rounded-md border border-accent-wicket/50 bg-accent-wicket/15 px-3 py-2 text-xs text-accent-wicket"
        >
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      ) : null}

      <div className="border-t border-line bg-bg-secondary/60 p-3">
        {user ? (
          <form onSubmit={handleSubmit} className="flex items-center gap-2">
            <label htmlFor={`chat-input-${matchId}`} className="sr-only">
              Send a message to match chat
            </label>
            <Input
              id={`chat-input-${matchId}`}
              name="chatMessage"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                if (errorMsg) setErrorMsg(null);
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && e.nativeEvent.isComposing) {
                  e.preventDefault();
                }
              }}
              maxLength={400}
              placeholder="React to the latest delivery..."
              disabled={sending}
            />
            <Button type="submit" variant="primary" disabled={sending || text.trim().length === 0}>
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">{sending ? "Sending" : "Send"}</span>
            </Button>
          </form>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 py-1 text-xs text-ink-secondary">
            <span>Sign in to join the live fan room (5 msgs / 10s limit).</span>
            <Link
              href="/login"
              className="inline-flex h-8 items-center rounded-md bg-accent-lime px-3 text-xs font-semibold text-bg transition hover:bg-[#d5ff78]"
            >
              Sign in
            </Link>
          </div>
        )}
      </div>
    </Card>
  );
}
