"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Brain, Eye, Layers, RotateCcw, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  BRAIN_REGIONS,
  type BrainRegionId,
} from "./brain-viewer-canvas";

let cachedBrainWebgl: boolean | null = null;
const noopSub = () => () => {};

function checkWebgl(): boolean {
  if (cachedBrainWebgl !== null) return cachedBrainWebgl;
  try {
    const canvas = document.createElement("canvas");
    cachedBrainWebgl = Boolean(
      canvas.getContext("webgl2") || canvas.getContext("webgl")
    );
  } catch {
    cachedBrainWebgl = false;
  }
  return cachedBrainWebgl;
}

function subscribeMotion(cb: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

const LazyBrainCanvas = dynamic(() => import("./brain-viewer-canvas"), {
  ssr: false,
  loading: () => (
    <div className="flex h-[340px] items-center justify-center text-xs text-slate-300 sm:h-[400px]">
      Loading Allen Human Reference Brain 3D Atlas (CC BY 4.0)...
    </div>
  ),
});

function AnatomicalSvgFallback({
  activeRegion,
  onSelect,
}: {
  activeRegion: BrainRegionId;
  onSelect: (id: BrainRegionId) => void;
}) {
  const zones: Array<{
    id: BrainRegionId;
    label: string;
    d: string;
    color: string;
  }> = [
    {
      id: "frontal",
      label: "Frontal Lobe",
      d: "M 95 140 C 90 78, 145 50, 200 58 L 200 135 L 108 150 Z",
      color: "#38bdf8",
    },
    {
      id: "parietal",
      label: "Parietal Lobe",
      d: "M 200 58 C 250 56, 290 74, 305 112 L 222 125 L 200 135 Z",
      color: "#34d399",
    },
    {
      id: "occipital",
      label: "Occipital Lobe",
      d: "M 305 112 C 325 138, 322 172, 292 184 L 245 162 L 222 125 Z",
      color: "#fbbf24",
    },
    {
      id: "temporal",
      label: "Temporal Lobe",
      d: "M 132 152 L 222 125 L 245 162 L 195 190 C 156 194, 134 176, 132 152 Z",
      color: "#a78bfa",
    },
    {
      id: "cerebellum",
      label: "Cerebellum",
      d: "M 245 165 C 288 168, 302 198, 270 218 L 232 212 Z",
      color: "#22d3ee",
    },
    {
      id: "brainstem",
      label: "Brainstem",
      d: "M 195 190 L 232 212 L 225 256 L 198 256 Z",
      color: "#f87171",
    },
  ];

  return (
    <div className="flex h-[340px] flex-col items-center justify-center p-4 sm:h-[400px]">
      <svg
        viewBox="0 0 420 280"
        role="img"
        aria-label="Anatomical sagittal brain atlas 2D reference diagram"
        className="h-full w-full max-w-md"
      >
        {zones.map((z) => {
          const isSelected = activeRegion === z.id;
          return (
            <path
              key={z.id}
              d={z.d}
              fill={z.color}
              fillOpacity={activeRegion === "all" || isSelected ? 0.85 : 0.25}
              stroke="#0f172a"
              strokeWidth={isSelected ? 2.5 : 1.2}
              className="cursor-pointer transition-opacity hover:opacity-100"
              onClick={() => onSelect(z.id)}
            >
              <title>{z.label}</title>
            </path>
          );
        })}
      </svg>
    </div>
  );
}

/**
 * Interactive 3D Anatomical Brain Atlas built on Allen Human Reference Atlas GLB (CC BY 4.0).
 * Educational neuroanatomical reference only; never represents patient-specific MRI scans.
 */
export function BrainViewer3D({
  className,
  variant = "full",
}: {
  className?: string;
  variant?: "full" | "hero";
}) {
  const [activeRegion, setActiveRegion] = React.useState<BrainRegionId>("all");
  const [ghostCortex, setGhostCortex] = React.useState(false);
  const [autoRotateToggle, setAutoRotateToggle] = React.useState<boolean | null>(
    null
  );
  const [manual2D, setManual2D] = React.useState(false);
  const [contextLost, setContextLost] = React.useState(false);
  const [resetSignal, setResetSignal] = React.useState(0);
  const [hoveredStructure, setHoveredStructure] = React.useState<string | null>(
    null
  );

  const webglReady = React.useSyncExternalStore(noopSub, checkWebgl, () => false);
  const reducedMotion = React.useSyncExternalStore(
    subscribeMotion,
    getMotionSnapshot,
    () => false
  );

  const show3D = webglReady && !manual2D && !contextLost;
  const autoRotate = autoRotateToggle ?? !reducedMotion;

  const activeMeta =
    BRAIN_REGIONS.find((r) => r.id === activeRegion) ?? BRAIN_REGIONS[0];

  if (variant === "hero") {
    return (
      <div
        aria-label="Interactive 3D Allen Human Brain Atlas"
        className={cn("relative w-full", className)}
      >
        <div className="relative mx-auto h-[340px] w-full sm:h-[420px] lg:h-[460px]">
          {/* Soft ambient halo + grounding shadow beneath the brain */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-8 rounded-full bg-[radial-gradient(circle_at_55%_45%,rgba(139,92,246,0.16),rgba(196,181,253,0.18)_48%,transparent_74%)] blur-2xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-14 bottom-6 left-14 h-8 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(109,40,217,0.28),transparent_72%)] blur-md"
          />

          {show3D ? (
            <LazyBrainCanvas
              activeRegion="all"
              ghostCortex={false}
              autoRotate={autoRotate}
              resetSignal={resetSignal}
              transparentCanvas
              lightingPreset="lavender"
              viewportClassName="relative z-10 h-full w-full"
              onSelectRegion={setActiveRegion}
              onHoverStructure={setHoveredStructure}
              onContextLost={() => setContextLost(true)}
            />
          ) : (
            <div className="relative z-10 flex h-full w-full items-center justify-center">
              <AnatomicalSvgFallback
                activeRegion={activeRegion}
                onSelect={setActiveRegion}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <section
      aria-label="3D Anatomical Brain Atlas"
      className={cn(
        "overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm",
        className
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-4 py-3">
        <div className="flex items-center gap-2">
          <span className="inline-flex size-8 items-center justify-center rounded-lg bg-accent text-accent-foreground">
            <Brain className="size-4" aria-hidden="true" />
          </span>
          <div>
            <h3 className="text-sm font-semibold">
              3D Human Anatomical Brain Atlas
            </h3>
            <p className="text-[11px] text-muted-foreground">
              Allen Human Reference Atlas (NIH 3D 3DPX-020960 · CC BY 4.0 · 283 meshes)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {show3D && (
            <>
              <Button
                type="button"
                size="sm"
                variant={ghostCortex ? "secondary" : "outline"}
                onClick={() => setGhostCortex((g) => !g)}
                aria-pressed={ghostCortex}
              >
                <Eye className="size-3.5" aria-hidden="true" />
                <span>Ghost Cortex</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant={autoRotate ? "secondary" : "outline"}
                onClick={() => setAutoRotateToggle(!autoRotate)}
                aria-pressed={autoRotate}
              >
                <RefreshCw className="size-3.5" aria-hidden="true" />
                <span>{autoRotate ? "Pause Spin" : "Spin"}</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  setActiveRegion("all");
                  setGhostCortex(false);
                  setResetSignal((n) => n + 1);
                }}
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                <span>Reset View</span>
              </Button>
            </>
          )}
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!webglReady || contextLost}
            onClick={() => setManual2D((v) => !v)}
          >
            <Layers className="size-3.5" aria-hidden="true" />
            <span>{show3D ? "2D Diagram" : "3D Model"}</span>
          </Button>
        </div>
      </div>

      <div className="grid lg:grid-cols-12">
        {/* OHIF-calibrated dark viewport */}
        <div className="bg-imaging-vault relative lg:col-span-8">
          {show3D ? (
            <LazyBrainCanvas
              activeRegion={activeRegion}
              ghostCortex={ghostCortex}
              autoRotate={autoRotate}
              resetSignal={resetSignal}
              onSelectRegion={setActiveRegion}
              onHoverStructure={setHoveredStructure}
              onContextLost={() => setContextLost(true)}
            />
          ) : (
            <AnatomicalSvgFallback
              activeRegion={activeRegion}
              onSelect={setActiveRegion}
            />
          )}

          <div className="pointer-events-none absolute right-3 bottom-3 left-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-300">
            <span className="rounded bg-slate-900/80 px-2 py-1 font-mono">
              {hoveredStructure
                ? `Structure: ${hoveredStructure}`
                : show3D
                  ? "Drag to orbit · Scroll to zoom · Click region to inspect"
                  : "Interactive 2D Sagittal Reference Atlas"}
            </span>
            <span className="rounded bg-slate-900/80 px-2 py-1">
              {activeMeta.label}
            </span>
          </div>
        </div>

        {/* Region selector + clinical atlas disclaimer */}
        <div className="flex flex-col justify-between gap-4 border-t p-4 lg:col-span-4 lg:border-t-0 lg:border-l">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Anatomical Regions
            </p>
            <div
              role="tablist"
              aria-label="Anatomical brain regions"
              className="flex flex-wrap gap-1.5"
            >
              {BRAIN_REGIONS.map((reg) => {
                const selected = reg.id === activeRegion;
                return (
                  <button
                    key={reg.id}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setActiveRegion(reg.id);
                      if (
                        reg.id === "limbic" ||
                        reg.id === "deep"
                      ) {
                        setGhostCortex(true);
                      }
                    }}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors",
                      selected
                        ? "border-primary bg-accent text-accent-foreground"
                        : "bg-background hover:bg-muted"
                    )}
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: reg.color }}
                      aria-hidden="true"
                    />
                    <span>{reg.label}</span>
                  </button>
                );
              })}
            </div>

            <div
              aria-live="polite"
              className="rounded-lg border bg-muted/40 p-3 text-xs"
            >
              <p className="font-semibold">{activeMeta.label}</p>
              <p className="mt-1 text-muted-foreground">
                {activeMeta.functionSummary}
              </p>
            </div>
          </div>

          <p className="rounded-md border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            Reference Atlas Notice: Interactive 3D human brain anatomy for clinician &amp; patient orientation. Not a diagnostic MRI reconstruction.
          </p>
        </div>
      </div>
    </section>
  );
}
