"use client";

import React, { createContext, useCallback, useContext, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

type ToastKind = "success" | "error" | "info" | "event";
interface ToastItem { id: string; title: string; description?: string; kind: ToastKind; }

const ToastContext = createContext<{ toast: (item: Omit<ToastItem, "id">) => void } | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const dismiss = useCallback((id: string) => setItems((prev) => prev.filter((t) => t.id !== id)), []);
  const toast = useCallback((item: Omit<ToastItem, "id">) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setItems((prev) => [...prev.slice(-3), { ...item, id }]);
    setTimeout(() => dismiss(id), 4200);
  }, [dismiss]);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed bottom-20 right-4 z-[90] flex w-full max-w-sm flex-col gap-2 sm:bottom-5 sm:right-5">
        <AnimatePresence initial={false}>
          {items.map((t) => {
            const Icon = t.kind === "success" ? CheckCircle2 : t.kind === "error" ? AlertTriangle : Info;
            const ringClass = t.kind === "success" ? "border-accent-lime/40 bg-bg-card/95" : t.kind === "error" ? "border-accent-wicket/45 bg-bg-card/95" : t.kind === "event" ? "border-accent-cyan/40 bg-bg-card/95" : "border-line-strong bg-bg-card/95";
            const iconClass = t.kind === "success" ? "text-accent-lime" : t.kind === "error" ? "text-accent-wicket" : t.kind === "event" ? "text-accent-cyan" : "text-ink-secondary";
            return (
              <motion.div key={t.id} layout initial={{ opacity: 0, y: 16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, x: 24, scale: 0.96 }} transition={{ duration: 0.22 }} className={`pointer-events-auto flex items-start gap-3 rounded-md border px-3.5 py-3 shadow-card backdrop-blur-md ${ringClass}`}>
                <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-ink-primary">{t.title}</p>
                  {t.description ? <p className="mt-0.5 text-xs text-ink-secondary">{t.description}</p> : null}
                </div>
                <button onClick={() => dismiss(t.id)} aria-label="Dismiss notification" className="text-ink-muted transition hover:text-ink-primary"><X className="h-3.5 w-3.5" /></button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside ToastProvider");
  return ctx;
}
