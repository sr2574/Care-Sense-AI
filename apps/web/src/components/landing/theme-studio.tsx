"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  Check,
  Monitor,
  Moon,
  Palette,
  ShieldAlert,
  Sparkles,
  Sun,
} from "lucide-react";

import {
  type Theme,
  type ThemePalette,
  useTheme,
} from "@/components/providers";
import { StatusPill } from "@/components/shared/status-pill";
import { cn } from "@/lib/utils";

interface PalettePresetMeta {
  id: ThemePalette;
  name: string;
  source: string;
  description: string;
  swatches: [string, string, string];
}

const PALETTE_PRESETS: PalettePresetMeta[] = [
  {
    id: "clinical-teal",
    name: "Clinical Teal",
    source: "CARE-SENSE Default",
    description: "Calm hospital slate with high-contrast surgical teal tokens.",
    swatches: ["#0f766e", "#e6f4f1", "#0284c7"],
  },
  {
    id: "modern-minimal",
    name: "Modern Minimal",
    source: "21st.dev Community Theme",
    description: "Crisp neutral whites and focused cobalt clinical accents.",
    swatches: ["#1d4ed8", "#e0f2fe", "#4f46e5"],
  },
  {
    id: "sage-garden",
    name: "Sage Garden",
    source: "21st.dev Community Theme",
    description: "Warm recovery linen paired with soothing botanical sage.",
    swatches: ["#445f4e", "#dde5dc", "#78716c"],
  },
  {
    id: "vercel",
    name: "Vercel Monochrome",
    source: "21st.dev Community Theme",
    description: "Sharp architectural contrast with bright telemetry chart lines.",
    swatches: ["#171717", "#ededed", "#3b82f6"],
  },
];

const MODE_OPTIONS: Array<{
  value: Theme;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  previewBg: string;
  previewCard: string;
  previewBar: string;
}> = [
  {
    value: "light",
    label: "Light",
    icon: Sun,
    previewBg: "bg-slate-100 text-slate-900",
    previewCard: "bg-white border-slate-200",
    previewBar: "bg-slate-300",
  },
  {
    value: "dark",
    label: "Dark",
    icon: Moon,
    previewBg: "bg-slate-950 text-slate-100",
    previewCard: "bg-slate-900 border-slate-800",
    previewBar: "bg-slate-700",
  },
  {
    value: "system",
    label: "System",
    icon: Monitor,
    previewBg: "bg-gradient-to-r from-slate-100 via-slate-200 to-slate-900",
    previewCard: "bg-white/90 border-slate-300",
    previewBar: "bg-slate-500",
  },
];

/**
 * Interactive Theme Studio adapting 21st.dev `@campsite/components/theme-toggle`
 * (id 554) visual wireframe cards and curated 21st.dev Community Themes site-wide.
 */
export function ThemeStudio() {
  const { theme, palette, mounted, setTheme, setPalette } = useTheme();

  return (
    <section
      id="theme-studio"
      aria-labelledby="theme-studio-heading"
      className="mt-10 rounded-2xl border bg-card p-6 text-card-foreground shadow-xs"
    >
      <div className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Palette className="size-5 text-primary" aria-hidden="true" />
            <h2 id="theme-studio-heading" className="text-lg font-semibold">
              Interactive Design Theme Studio
            </h2>
          </div>
          <p className="mt-1 text-xs text-muted-foreground">
            Switch 21st.dev community design palettes and color modes live across every CARE-SENSE AI clinical workspace.
          </p>
        </div>

        <StatusPill tone="info" label="WCAG AA Calibrated Tokens" />
      </div>

      <div className="mt-5 grid gap-6 lg:grid-cols-12">
        {/* Left: Mode Toggle cards adapted from 21st.dev @campsite/theme-toggle */}
        <div className="space-y-3 lg:col-span-5">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            Interface Color Mode
          </p>
          <div
            role="radiogroup"
            aria-label="Interface color mode"
            className="grid grid-cols-3 gap-2.5"
          >
            {MODE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = mounted ? theme === opt.value : opt.value === "light";
              return (
                <button
                  key={opt.value}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setTheme(opt.value)}
                  className={cn(
                    "relative flex flex-col items-stretch rounded-lg border p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    isSelected
                      ? "border-primary bg-accent/40 ring-1 ring-primary"
                      : "bg-background hover:bg-muted/60"
                  )}
                >
                  {/* Mini workspace wireframe inspired by 21st.dev theme-toggle */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "h-16 w-full overflow-hidden rounded-md border p-2",
                      opt.previewBg
                    )}
                  >
                    <div className="flex gap-1.5">
                      <div className={cn("h-10 w-3 rounded-xs border", opt.previewCard)} />
                      <div className={cn("flex-1 space-y-1.5 rounded-xs border p-1.5", opt.previewCard)}>
                        <div className={cn("h-1.5 w-3/4 rounded-full", opt.previewBar)} />
                        <div className={cn("h-1.5 w-1/2 rounded-full opacity-70", opt.previewBar)} />
                      </div>
                    </div>
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-1 px-0.5 text-xs font-semibold">
                    <span className="flex items-center gap-1">
                      <Icon className="size-3.5 text-primary" aria-hidden="true" />
                      <span>{opt.label}</span>
                    </span>
                    {isSelected && <Check className="size-3.5 text-primary" aria-hidden="true" />}
                  </div>

                  {isSelected && (
                    <motion.span
                      layoutId="activeThemeMode"
                      transition={{ type: "spring", stiffness: 360, damping: 30 }}
                      className="mt-1.5 block h-0.5 w-full rounded-full bg-primary"
                    />
                  )}
                </button>
              );
            })}
          </div>

          {/* Live Patient Card Theme Preview */}
          <div className="rounded-lg border bg-background p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold">Live Clinical Card Preview</span>
              <span className="inline-flex items-center gap-1 text-[11px] text-primary">
                <Sparkles className="size-3" aria-hidden="true" />
                <span>Synced Live</span>
              </span>
            </div>
            <div className="mt-2.5 flex items-center justify-between rounded-md border bg-card p-2.5">
              <div>
                <p className="font-semibold">Subhajit Das · MRN-2026-00001</p>
                <p className="text-[11px] text-muted-foreground">
                  Post-Craniotomy Recovery · Day 4
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
                <ShieldAlert className="size-3" aria-hidden="true" />
                <span>Penicillin</span>
              </span>
            </div>
            <div className="mt-2 flex gap-1.5">
              <span
                className="h-2 flex-1 rounded-full"
                style={{ backgroundColor: "var(--chart-1)" }}
              />
              <span
                className="h-2 flex-1 rounded-full"
                style={{ backgroundColor: "var(--chart-3)" }}
              />
              <span
                className="h-2 flex-1 rounded-full"
                style={{ backgroundColor: "var(--chart-4)" }}
              />
            </div>
          </div>
        </div>

        {/* Right: 21st.dev Curated Theme Palette Switcher */}
        <div className="space-y-3 lg:col-span-7">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
            21st.dev Curated Theme Presets
          </p>
          <div
            role="radiogroup"
            aria-label="21st.dev theme palette presets"
            className="grid gap-3 sm:grid-cols-2"
          >
            {PALETTE_PRESETS.map((preset) => {
              const isSelected = mounted
                ? palette === preset.id
                : preset.id === "clinical-teal";
              return (
                <button
                  key={preset.id}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  onClick={() => setPalette(preset.id)}
                  className={cn(
                    "relative flex min-h-28 flex-col justify-between rounded-xl border p-4 text-left transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                    isSelected
                      ? "border-primary bg-accent/35 ring-1 ring-primary"
                      : "bg-background hover:border-primary/40 hover:bg-muted/40"
                  )}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold">{preset.name}</p>
                      <p className="text-[11px] font-medium text-primary">
                        {preset.source}
                      </p>
                    </div>
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {preset.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="size-4 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {preset.description}
                  </p>
                  <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium">
                    <span className="text-muted-foreground">
                      Applies to all 4 portals
                    </span>
                    {isSelected && (
                      <span className="inline-flex items-center gap-1 text-primary">
                        <Check className="size-3.5" aria-hidden="true" />
                        <span>Active Theme</span>
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
