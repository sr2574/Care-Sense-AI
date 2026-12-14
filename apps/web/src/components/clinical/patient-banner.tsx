"use client";

import * as React from "react";
import { ShieldAlert, UserCheck } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export interface PatientBannerAllergy {
  id: string;
  allergen: string;
  severity?: string | null;
  reaction?: string | null;
}

export interface PatientBannerProps {
  patient: {
    id: string;
    mrn: string;
    full_name: string;
    gender?: string | null;
    date_of_birth?: string | null;
    blood_group?: string | null;
    phone?: string | null;
    status?: string | null;
  } | null;
  allergies?: PatientBannerAllergy[];
  actions?: React.ReactNode;
  emptyPrompt?: string;
  className?: string;
}

function formatAgeLabel(dob?: string | null): string | null {
  if (!dob) return null;
  const parsed = new Date(dob);
  if (Number.isNaN(parsed.getTime())) return dob;
  const now = new Date();
  let age = now.getFullYear() - parsed.getFullYear();
  const m = now.getMonth() - parsed.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < parsed.getDate())) {
    age -= 1;
  }
  return age >= 0 ? `${age}y (${dob})` : dob;
}

export function PatientBanner({
  patient,
  allergies = [],
  actions,
  emptyPrompt = "Select a patient from the directory to review their clinical banner.",
  className,
}: PatientBannerProps) {
  if (!patient) {
    return (
      <div
        className={cn(
          "rounded-lg border border-dashed bg-muted/30 px-4 py-3 text-sm text-muted-foreground",
          className
        )}
      >
        {emptyPrompt}
      </div>
    );
  }

  const ageLabel = formatAgeLabel(patient.date_of_birth);

  return (
    <section
      aria-label="Active patient clinical summary"
      className={cn(
        "rounded-lg border bg-card px-4 py-3 text-card-foreground shadow-xs",
        className
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <UserCheck className="size-4 text-primary" aria-hidden="true" />
            <h2 className="text-base font-semibold tracking-tight">
              {patient.full_name}
            </h2>
            <Badge variant="outline" className="font-mono text-xs tabular-nums">
              {patient.mrn}
            </Badge>
            {patient.status && (
              <Badge variant="secondary" className="text-xs">
                {patient.status}
              </Badge>
            )}
          </div>

          <dl className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted-foreground">
            {patient.gender && (
              <div className="flex items-center gap-1">
                <dt className="font-medium text-foreground/80">Sex:</dt>
                <dd className="capitalize">{patient.gender}</dd>
              </div>
            )}
            {ageLabel && (
              <div className="flex items-center gap-1">
                <dt className="font-medium text-foreground/80">Age / DOB:</dt>
                <dd className="tabular-nums">{ageLabel}</dd>
              </div>
            )}
            {patient.blood_group && (
              <div className="flex items-center gap-1">
                <dt className="font-medium text-foreground/80">Blood Group:</dt>
                <dd className="font-semibold text-foreground">{patient.blood_group}</dd>
              </div>
            )}
            {patient.phone && (
              <div className="flex items-center gap-1">
                <dt className="font-medium text-foreground/80">Phone:</dt>
                <dd className="tabular-nums">{patient.phone}</dd>
              </div>
            )}
          </dl>
        </div>

        {actions && <div className="print:hidden flex flex-wrap gap-2">{actions}</div>}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t pt-2 text-xs">
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <ShieldAlert
            className={cn(
              "size-3.5",
              allergies.length > 0 ? "text-destructive" : "text-muted-foreground"
            )}
            aria-hidden="true"
          />
          <span>Allergies:</span>
        </span>
        {allergies.length === 0 ? (
          <span className="inline-flex items-center gap-1 rounded border border-amber-300 bg-amber-50 px-2 py-0.5 font-medium text-amber-900 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
            Not recorded — verify allergies before prescribing
          </span>
        ) : (
          allergies.map((a) => (
            <span
              key={a.id}
              className="inline-flex items-center gap-1 rounded border border-red-300 bg-red-50 px-2 py-0.5 font-medium text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200"
            >
              <span>{a.allergen}</span>
              {a.severity && (
                <span className="opacity-80">({a.severity})</span>
              )}
            </span>
          ))
        )}
      </div>
    </section>
  );
}
