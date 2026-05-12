import Link from "next/link";

import { cn } from "@/lib/utils/cn";

export function Panel({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("rounded-[28px] border border-border/70 bg-white/80 p-6 shadow-panel backdrop-blur", className)} {...props} />;
}

export function SectionHeading({
  eyebrow,
  title,
  description
}: {
  eyebrow?: string;
  title: string;
  description?: string;
}) {
  return (
    <div className="space-y-2">
      {eyebrow ? <p className="text-xs font-semibold uppercase tracking-[0.2em] text-clay">{eyebrow}</p> : null}
      <div className="space-y-1">
        <h2 className="font-display text-2xl text-ink">{title}</h2>
        {description ? <p className="max-w-2xl text-sm text-ink/70">{description}</p> : null}
      </div>
    </div>
  );
}

export function Button({
  className,
  variant = "primary",
  asChild,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  asChild?: boolean;
}) {
  const styles = {
    primary: "bg-ink text-white hover:bg-ink/90",
    secondary: "bg-pine text-white hover:bg-pine/90",
    ghost: "bg-ink/5 text-ink hover:bg-ink/10",
    danger: "bg-clay text-white hover:bg-clay/90"
  }[variant];

  if (asChild && props.children) {
    return (
      <span className={cn("inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition", styles, className)}>
        {props.children}
      </span>
    );
  }

  return <button className={cn("inline-flex h-11 items-center justify-center rounded-full px-5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60", styles, className)} {...props} />;
}

export function StatusPill({ label, tone = "default" }: { label: string; tone?: "default" | "success" | "warning" | "danger" | "info" }) {
  const tones = {
    default: "bg-ink/8 text-ink/70",
    success: "bg-emerald-100 text-emerald-700",
    warning: "bg-amber-100 text-amber-800",
    danger: "bg-rose-100 text-rose-700",
    info: "bg-sky-100 text-sky-700"
  }[tone];

  return <span className={cn("inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]", tones)}>{label}</span>;
}

export function NavLink({ href, active, children }: { href: string; active: boolean; children: React.ReactNode }) {
  return (
    <Link
      href={href}
      className={cn(
        "rounded-full px-4 py-2 text-sm font-semibold transition",
        active ? "bg-ink text-white" : "text-ink/65 hover:bg-ink/6 hover:text-ink"
      )}
    >
      {children}
    </Link>
  );
}
