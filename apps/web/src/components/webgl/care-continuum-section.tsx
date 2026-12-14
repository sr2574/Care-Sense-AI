"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { Box, Layers } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { ContinuumNodeSpec } from "./care-continuum-canvas";

const CONTINUUM_STAGES: Array<
  ContinuumNodeSpec & {
    roleHint: string;
    summary: string;
    safetyNote: string;
  }
> = [
  {
    id: "hospital",
    label: "Hospital Ops",
    roleHint: "Receptionist & Admin",
    color: "#0f766e",
    position: [-3.4, -0.35, 0],
    summary:
      "Unique MRN issuance, conflict-free appointment scheduling, live queue tokens, ward/bed allocation, and transparent INR billing.",
    safetyNote: "Row-level locking prevents concurrent bed or slot double-booking.",
  },
  {
    id: "doctor",
    label: "Doctor EMR",
    roleHint: "Clinician Sign-off",
    color: "#0369a1",
    position: [-1.7, 0.35, 0.3],
    summary:
      "Longitudinal patient banner, allergies, ICD-10 diagnoses, append-only versioned SOAP notes, prescriptions, and HL7 FHIR R4 export.",
    safetyNote: "Clinical history is append-only; no silent overwrites.",
  },
  {
    id: "patient",
    label: "Patient Care",
    roleHint: "EN / हिन्दी / বাংলা",
    color: "#0d9488",
    position: [0, -0.25, 0.5],
    summary:
      "Accessible daily check-ins, approved prescriptions, doctor-published multilingual care tasks, and speech-supported patient assistance.",
    safetyNote: "Missing vitals are never treated as healthy normal values.",
  },
  {
    id: "ai",
    label: "Medical AI Lab",
    roleHint: "Verification Gate",
    color: "#d97706",
    position: [1.7, 0.35, 0.2],
    summary:
      "Private MRI storage vault, SHA-256 checksum tracking, adapter version registry, and mandatory doctor review before patient release.",
    safetyNote: "Preliminary findings only; blocked honestly until verified weights exist.",
  },
  {
    id: "recovery",
    label: "Recovery Monitor",
    roleHint: "Rules Escalation",
    color: "#15803d",
    position: [3.4, -0.35, 0],
    summary:
      "Post-discharge clinical threshold engine tracking pain, fever, SpO2, wound status, and clinician acknowledgement/escalation.",
    safetyNote: "Directs urgent symptoms to 112 / 108 emergency care immediately.",
  },
];

function ContinuumSvgFallback({
  activeId,
  onSelect,
}: {
  activeId: string;
  onSelect: (id: string) => void;
}) {
  return (
    <div className="flex h-60 w-full items-center justify-center overflow-x-auto px-4">
      <svg
        viewBox="0 0 760 170"
        role="img"
        aria-label="Care Continuum diagram connecting Hospital Operations, Doctor EMR, Patient Care, Medical AI Lab, and Recovery Monitoring"
        className="h-44 w-full max-w-3xl"
      >
        <path
          d="M 75 95 C 190 35, 290 140, 380 85 C 470 30, 570 130, 685 85"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.25"
          strokeWidth="3"
          strokeDasharray="6 6"
        />
        {CONTINUUM_STAGES.map((stage, idx) => {
          const cx = 75 + idx * 152.5;
          const cy = idx % 2 === 0 ? 95 : 65;
          const isActive = stage.id === activeId;
          return (
            <g
              key={stage.id}
              onClick={() => onSelect(stage.id)}
              className="cursor-pointer"
            >
              {isActive && (
                <circle
                  cx={cx}
                  cy={cy}
                  r={30}
                  fill="none"
                  stroke={stage.color}
                  strokeWidth="2.5"
                />
              )}
              <circle
                cx={cx}
                cy={cy}
                r={22}
                fill={stage.color}
                opacity={isActive ? 1 : 0.85}
              />
              <text
                x={cx}
                y={cy + 44}
                textAnchor="middle"
                fill="currentColor"
                fontSize="12"
                fontWeight={isActive ? "700" : "500"}
              >
                {stage.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

const LazyContinuumCanvas = dynamic(
  () => import("./care-continuum-canvas"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-60 items-center justify-center text-xs text-muted-foreground">
        Initializing Care Continuum visualization...
      </div>
    ),
  }
);

let cachedWebglSupport: boolean | null = null;
const noopSubscribe = () => () => {};

function getWebglSupportSnapshot(): boolean {
  if (cachedWebglSupport !== null) return cachedWebglSupport;
  try {
    const probe = document.createElement("canvas");
    cachedWebglSupport = Boolean(
      probe.getContext("webgl2") || probe.getContext("webgl")
    );
  } catch {
    cachedWebglSupport = false;
  }
  return cachedWebglSupport;
}

function subscribeReducedMotion(callback: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function CareContinuumSection() {
  const [activeId, setActiveId] = React.useState(CONTINUUM_STAGES[0].id);
  const [manualViewMode, setManualViewMode] = React.useState<"3d" | "2d" | null>(null);
  const [contextLost, setContextLost] = React.useState(false);

  const webglReady = React.useSyncExternalStore(
    noopSubscribe,
    getWebglSupportSnapshot,
    () => false
  );
  const reducedMotion = React.useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    () => false
  );

  const activeStage =
    CONTINUUM_STAGES.find((s) => s.id === activeId) ?? CONTINUUM_STAGES[0];

  const defaultMode: "3d" | "2d" =
    !webglReady || reducedMotion || contextLost ? "2d" : "3d";
  const effectiveMode = manualViewMode ?? defaultMode;
  const show3d = effectiveMode === "3d" && webglReady && !contextLost;

  return (
    <section
      aria-labelledby="continuum-heading"
      className="mt-10 rounded-lg border bg-card p-5 text-card-foreground"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 id="continuum-heading" className="text-lg font-semibold">
            Connected Care Continuum
          </h2>
          <p className="text-xs text-muted-foreground">
            Interactive architecture linking Hospital Operations, Clinician EMR, Patient Care, Medical AI Review, and Post-Op Recovery.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!webglReady || contextLost}
          onClick={() =>
            setManualViewMode(show3d ? "2d" : "3d")
          }
        >
          {show3d ? (
            <>
              <Layers className="size-3.5" aria-hidden="true" />
              <span>Accessible 2D View</span>
            </>
          ) : (
            <>
              <Box className="size-3.5" aria-hidden="true" />
              <span>Interactive 3D View</span>
            </>
          )}
        </Button>
      </div>

      <div className="mt-3 rounded-md border bg-muted/20">
        {show3d ? (
          <LazyContinuumCanvas
            nodes={CONTINUUM_STAGES}
            activeId={activeId}
            onSelect={setActiveId}
            onContextLost={() => setContextLost(true)}
          />
        ) : (
          <ContinuumSvgFallback activeId={activeId} onSelect={setActiveId} />
        )}
      </div>

      <div
        role="tablist"
        aria-label="Care Continuum stages"
        className="mt-3 grid gap-2 sm:grid-cols-5"
      >
        {CONTINUUM_STAGES.map((stage) => {
          const isSelected = stage.id === activeId;
          return (
            <button
              key={stage.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setActiveId(stage.id)}
              className={cn(
                "min-h-11 rounded-md border px-3 py-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                isSelected
                  ? "border-primary bg-accent text-accent-foreground"
                  : "bg-background hover:bg-muted"
              )}
            >
              <p className="font-semibold">{stage.label}</p>
              <p className="text-[11px] text-muted-foreground">{stage.roleHint}</p>
            </button>
          );
        })}
      </div>

      <div
        aria-live="polite"
        className="mt-3 rounded-md border bg-muted/30 p-3 text-xs"
      >
        <p className="font-semibold">
          {activeStage.label} ({activeStage.roleHint})
        </p>
        <p className="mt-1 text-muted-foreground">{activeStage.summary}</p>
        <p className="mt-1 font-medium text-primary">{activeStage.safetyNote}</p>
      </div>
    </section>
  );
}
