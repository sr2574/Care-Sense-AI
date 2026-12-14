"use client";

import * as React from "react";
import { motion } from "motion/react";
import {
  Activity,
  ArrowRight,
  Globe,
  Palette,
  ScanSearch,
  ShieldAlert,
  Stethoscope,
} from "lucide-react";

import { StatusPill } from "@/components/shared/status-pill";
import { Link } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

interface InteractiveHeroProps {
  eyebrow: string;
  title: string;
  description: string;
  doctorCta: string;
  patientCta: string;
}

const PREVIEW_MODULES = [
  {
    id: "recovery",
    label: "Post-Op Monitor",
    icon: Activity,
    badge: "Rules Engine",
    metricTitle: "Recovery Command Telemetry",
    metricSub: "Clinician-configured alerts track pain, fever, SpO2, and missed check-ins.",
    rows: [
      { left: "Pain Score Threshold", right: "Alert if > 6", status: "Active Rule" },
      { left: "Post-Op SpO2 Floor", right: "Alert if < 94%", status: "Active Rule" },
      { left: "Patient Check-In Telemetry", right: "Daily @ 09:00", status: "Audit Logged" },
    ],
  },
  {
    id: "mri",
    label: "Brain MRI Lab",
    icon: ScanSearch,
    badge: "Clinician Sign-off",
    metricTitle: "Medical Imaging Vault & Gate",
    metricSub: "Private object storage with SHA-256 checksums and mandatory clinician review.",
    rows: [
      { left: "Upload Validation", right: "PNG / JPEG <= 10MB", status: "Verified" },
      { left: "Model Weights Adapter", right: "Explicitly gated", status: "Honest Block" },
      { left: "Patient Release", right: "Requires Dr Sign-Off", status: "Enforced" },
    ],
  },
  {
    id: "voice",
    label: "EN / हिन्दी / বাংলা",
    icon: Globe,
    badge: "Multilingual Care",
    metricTitle: "Confirmation-Gated Care Assistant",
    metricSub: "Text and speech assistance across English, Hindi, and Bengali with 112/108 bypass.",
    rows: [
      { left: "Medication & Care Tasks", right: "Approved Plans Only", status: "Read-Safe" },
      { left: "Symptom Log Entry", right: "Confirmation Modal", status: "Doctor Safe" },
      { left: "Emergency Escalation", right: "India 112 / 108", status: "Always Live" },
    ],
  },
] as const;

export function InteractiveHero({
  eyebrow,
  title,
  description,
  doctorCta,
  patientCta,
}: InteractiveHeroProps) {
  const heroRef = React.useRef<HTMLElement | null>(null);
  const [selectedMod, setSelectedMod] =
    React.useState<(typeof PREVIEW_MODULES)[number]["id"]>("recovery");

  const handlePointerMove = React.useCallback(
    (event: React.PointerEvent<HTMLElement>) => {
      const el = heroRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      el.style.setProperty("--grid-x", `${event.clientX - rect.left}px`);
      el.style.setProperty("--grid-y", `${event.clientY - rect.top}px`);
    },
    []
  );

  const activePreview =
    PREVIEW_MODULES.find((m) => m.id === selectedMod) ?? PREVIEW_MODULES[0];

  return (
    <section
      ref={heroRef}
      onPointerMove={handlePointerMove}
      className="relative overflow-hidden rounded-2xl border bg-card p-6 shadow-xs sm:p-10"
    >
      {/* Interactive architectural clinical grid */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-45"
        style={{
          backgroundImage:
            "linear-gradient(to right, var(--border) 1px, transparent 1px), linear-gradient(to bottom, var(--border) 1px, transparent 1px)",
          backgroundSize: "36px 36px",
          maskImage:
            "radial-gradient(ellipse 78% 70% at 65% 25%, #000 35%, transparent 100%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 motion-reduce:hidden"
        style={{
          background:
            "radial-gradient(460px circle at var(--grid-x, 60%) var(--grid-y, 35%), color-mix(in srgb, var(--primary) 13%, transparent), transparent 70%)",
        }}
      />

      <div className="relative z-10 grid items-center gap-8 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-7">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border bg-accent px-3 py-1 text-xs font-semibold text-accent-foreground">
              <Stethoscope className="size-3.5" aria-hidden="true" />
              <span>{eyebrow}</span>
            </span>
            <StatusPill tone="stable" label="Open Workspace Mode" />
          </div>

          <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-[2.65rem] lg:leading-[1.15]">
            {title}
          </h1>

          <p className="max-w-2xl text-base text-muted-foreground">
            {description}
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <Link
              href="/doctor"
              className="inline-flex min-h-11 items-center gap-2 rounded-md bg-primary px-5 py-2.5 text-sm font-medium text-primary-foreground shadow-xs transition-colors hover:bg-primary/90 focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>{doctorCta}</span>
              <ArrowRight className="size-4" aria-hidden="true" />
            </Link>

            <Link
              href="/patient"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border bg-background px-5 py-2.5 text-sm font-medium text-foreground transition-colors hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"
            >
              <span>{patientCta}</span>
            </Link>

            <a
              href="#theme-studio"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-3 py-2 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <Palette className="size-4 text-primary" aria-hidden="true" />
              <span>Explore Live Themes</span>
            </a>
          </div>
        </div>

        {/* Interactive Clinical Telemetry Preview Widget */}
        <div className="lg:col-span-5">
          <div className="rounded-xl border bg-background/95 p-4 shadow-sm backdrop-blur-xs">
            <div
              role="tablist"
              aria-label="Clinical workflow preview tabs"
              className="grid grid-cols-3 gap-1 rounded-lg border bg-muted/60 p-1"
            >
              {PREVIEW_MODULES.map((mod) => {
                const Icon = mod.icon;
                const active = mod.id === selectedMod;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedMod(mod.id)}
                    className={cn(
                      "relative flex min-h-10 items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-xs font-medium transition-colors",
                      active
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="heroPreviewTab"
                        transition={{ type: "spring", stiffness: 360, damping: 32 }}
                        className="absolute inset-0 rounded-md border bg-card shadow-xs"
                      />
                    )}
                    <Icon className="relative z-10 size-3.5 text-primary" aria-hidden="true" />
                    <span className="relative z-10 truncate">{mod.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-4 space-y-3" aria-live="polite">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-sm font-semibold">{activePreview.metricTitle}</p>
                  <p className="text-xs text-muted-foreground">
                    {activePreview.metricSub}
                  </p>
                </div>
                <span className="shrink-0 rounded-md border bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">
                  {activePreview.badge}
                </span>
              </div>

              <div className="space-y-2">
                {activePreview.rows.map((r) => (
                  <div
                    key={r.left}
                    className="flex items-center justify-between gap-2 rounded-md border bg-card px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium">{r.left}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {r.right}
                      </p>
                    </div>
                    <span className="rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-foreground">
                      {r.status}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex items-center justify-between border-t pt-2 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1">
                  <ShieldAlert className="size-3.5 text-primary" aria-hidden="true" />
                  <span>RBAC + Audit Trail Active</span>
                </span>
                <span className="font-mono">EN · HI · BN</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
