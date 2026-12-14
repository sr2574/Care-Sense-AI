"use client";

import * as React from "react";
import {
  Activity,
  ArrowRight,
  Building2,
  ClipboardList,
  Stethoscope,
} from "lucide-react";

import { SpotlightCard } from "@/components/landing/spotlight-card";
import { Link } from "@/i18n/navigation";

interface PortalBentoProps {
  roleLabels: {
    doctor: string;
    patient: string;
    receptionist: string;
    admin: string;
  };
}

const BENTO_PORTALS = [
  {
    role: "doctor" as const,
    href: "/doctor",
    icon: Stethoscope,
    span: "lg:col-span-7",
    description:
      "Sticky clinical patient banner, allergies, ICD-10 diagnoses, versioned SOAP notes, multi-item Rx, Brain Tumour AI Lab & Recovery Command.",
    chips: ["EMR & SOAP", "Brain MRI Lab", "Recovery Alerts", "FHIR R4"],
  },
  {
    role: "patient" as const,
    href: "/patient",
    icon: Activity,
    span: "lg:col-span-5",
    description:
      "Accessible daily check-ins, 0–10 pain/fatigue scale, approved prescriptions, care tasks, trend charts & EN/HI/BN voice assistant.",
    chips: ["EN / हिन्दी / বাংলা", "Voice + Text", "Printable Rx"],
  },
  {
    role: "receptionist" as const,
    href: "/receptionist",
    icon: ClipboardList,
    span: "lg:col-span-5",
    description:
      "Fast MRN registration, conflict-free appointment slots, token queue, bed admissions, and exact paise-math INR billing receipts.",
    chips: ["Queue Tokens", "Ward Beds", "Billing & UPI"],
  },
  {
    role: "admin" as const,
    href: "/admin",
    icon: Building2,
    span: "lg:col-span-7",
    description:
      "Hospital analytics charts with tabular accessibility view, departments & staff provisioning, automation scheduler, and CSV audit export.",
    chips: ["Live KPIs", "AI Governance", "CSV Audit Export"],
  },
];

export function PortalBento({ roleLabels }: PortalBentoProps) {
  return (
    <section aria-labelledby="portals-heading" className="mt-10 space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 id="portals-heading" className="text-lg font-semibold">
            Direct Role Workspaces
          </h2>
          <p className="text-xs text-muted-foreground">
            Hover or tab through role portals — Open Workspace Mode gives instant access without login friction.
          </p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-12">
        {BENTO_PORTALS.map((portal) => {
          const Icon = portal.icon;
          const title = roleLabels[portal.role];
          return (
            <SpotlightCard key={portal.role} className={portal.span}>
              <Link
                href={portal.href}
                className="flex h-full flex-col justify-between p-5 focus-visible:outline-2 focus-visible:outline-ring"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="inline-flex size-9 items-center justify-center rounded-lg border bg-accent text-accent-foreground">
                        <Icon className="size-4.5" aria-hidden="true" />
                      </span>
                      <h3 className="text-base font-semibold">{title}</h3>
                    </div>
                    <ArrowRight
                      className="size-4 text-muted-foreground transition-transform group-hover:translate-x-1 group-hover:text-primary"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="mt-3 text-sm text-muted-foreground">
                    {portal.description}
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-1.5 border-t pt-3">
                  {portal.chips.map((chip) => (
                    <span
                      key={chip}
                      className="rounded-md border bg-muted/60 px-2 py-0.5 text-[11px] font-medium text-foreground"
                    >
                      {chip}
                    </span>
                  ))}
                </div>
              </Link>
            </SpotlightCard>
          );
        })}
      </div>
    </section>
  );
}
