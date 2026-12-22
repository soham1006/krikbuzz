import React from "react";
import { cn } from "@/lib/utils";

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "ghost" | "danger" | "cyan";
  size?: "sm" | "md" | "lg";
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant = "primary", size = "md", disabled, ...props }, ref) => {
    const variants = {
      primary: "bg-accent-lime text-bg font-semibold hover:bg-[#d5ff78] active:scale-[0.98] shadow-[0_1px_0_rgba(255,255,255,0.25)_inset]",
      cyan: "bg-accent-cyan text-bg font-semibold hover:bg-[#5ce3ff] active:scale-[0.98]",
      secondary: "bg-bg-elevated text-ink-primary border border-line-strong hover:bg-[#223047] hover:border-[#3A4D6A] active:scale-[0.98]",
      ghost: "bg-transparent text-ink-secondary hover:text-ink-primary hover:bg-bg-elevated/70",
      danger: "bg-accent-wicket/15 text-accent-wicket border border-accent-wicket/40 hover:bg-accent-wicket/25",
    };
    const sizes = { sm: "h-8 px-3 text-xs rounded-md", md: "h-10 px-4 text-sm rounded-md", lg: "h-11 px-5 text-sm rounded-md" };
    return (
      <button
        ref={ref}
        disabled={disabled}
        className={cn("inline-flex items-center justify-center gap-2 whitespace-nowrap transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50", variants[variant], sizes[size], className)}
        {...props}
      />
    );
  }
);
Button.displayName = "Button";

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-md border border-line bg-bg-card shadow-card", className)} {...props} />;
}

export function Badge({ className, variant = "default", children }: { className?: string; variant?: "default" | "live" | "cyan" | "wicket" | "lime" | "amber"; children: React.ReactNode }) {
  const styles = {
    default: "bg-bg-elevated text-ink-secondary border-line-strong",
    live: "bg-accent-lime/15 text-accent-lime border-accent-lime/40",
    lime: "bg-accent-lime text-bg border-accent-lime font-bold",
    cyan: "bg-accent-cyan/15 text-accent-cyan border-accent-cyan/40",
    wicket: "bg-accent-wicket/15 text-accent-wicket border-accent-wicket/40",
    amber: "bg-accent-amber/15 text-accent-amber border-accent-amber/40",
  };
  return <span className={cn("inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-wider", styles[variant], className)}>{children}</span>;
}

export function LiveDot({ className }: { className?: string }) {
  return (
    <span className={cn("relative inline-flex h-2 w-2 shrink-0", className)}>
      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent-lime opacity-70" />
      <span className="relative inline-flex h-2 w-2 rounded-full bg-accent-lime" />
    </span>
  );
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn("h-10 w-full rounded-md border border-line-strong bg-bg-secondary px-3 text-sm text-ink-primary placeholder:text-ink-muted transition focus:border-accent-lime/70 focus:outline-none focus:ring-1 focus:ring-accent-lime/40 disabled:opacity-50", className)}
      {...props}
    />
  )
);
Input.displayName = "Input";

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("skeleton rounded", className)} />;
}

export function EmptyState({ icon, title, description, action }: { icon: React.ReactNode; title: string; description: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-line-strong bg-bg-secondary/60 px-6 py-10 text-center">
      <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-md border border-line-strong bg-bg-card text-ink-secondary">{icon}</div>
      <h3 className="text-sm font-semibold text-ink-primary">{title}</h3>
      <p className="mt-1 max-w-xs text-xs leading-relaxed text-ink-secondary">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
