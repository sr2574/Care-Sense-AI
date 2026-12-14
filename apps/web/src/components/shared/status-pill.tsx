import { cva, type VariantProps } from "class-variance-authority";
import { AlertOctagon, AlertTriangle, CheckCircle2, Info } from "lucide-react";

import { cn } from "@/lib/utils";

const statusPillVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium",
  {
    variants: {
      tone: {
        stable:
          "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
        warning:
          "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300",
        critical:
          "border-red-200 bg-red-50 text-red-800 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300",
        info: "border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-900 dark:bg-sky-950/60 dark:text-sky-300",
      },
    },
    defaultVariants: {
      tone: "info",
    },
  }
);

const TONE_ICONS = {
  stable: CheckCircle2,
  warning: AlertTriangle,
  critical: AlertOctagon,
  info: Info,
} as const;

export interface StatusPillProps
  extends VariantProps<typeof statusPillVariants> {
  label: string;
  className?: string;
}

/**
 * Accessible semantic status indicator: always pairs icon + text label (WCAG 1.4.1).
 */
export function StatusPill({
  tone = "info",
  label,
  className,
}: StatusPillProps) {
  const Icon = TONE_ICONS[tone ?? "info"];
  return (
    <span className={cn(statusPillVariants({ tone }), className)}>
      <Icon className="size-3.5 shrink-0" aria-hidden="true" />
      <span>{label}</span>
    </span>
  );
}
