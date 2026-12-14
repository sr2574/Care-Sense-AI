import { type UserRole } from "./api-client";

export const queryKeys = {
  workspaceMe: (role: UserRole) => ["workspace", "me", role] as const,
  notifications: (role: UserRole) => ["notifications", role] as const,
  hms: (role: UserRole) => ({
    patients: (q?: string) => ["hms", role, "patients", q ?? ""] as const,
    patientMe: () => ["hms", role, "patient", "me"] as const,
    emr: (patientId: string) => ["hms", role, "emr", patientId] as const,
    departments: () => ["hms", role, "departments"] as const,
    doctors: () => ["hms", role, "doctors"] as const,
    users: () => ["hms", role, "users"] as const,
    appointments: () => ["hms", role, "appointments"] as const,
    queue: () => ["hms", role, "queue"] as const,
    wards: () => ["hms", role, "wards"] as const,
    admissions: () => ["hms", role, "admissions"] as const,
    invoices: () => ["hms", role, "invoices"] as const,
    audit: () => ["hms", role, "audit"] as const,
  }),
  platform: (role: UserRole) => ({
    models: () => ["platform", role, "models"] as const,
    studies: () => ["platform", role, "studies"] as const,
    releasedImaging: (patientId: string) =>
      ["platform", role, "released-imaging", patientId] as const,
    doctorCommand: () => ["platform", role, "doctor-command"] as const,
    rules: () => ["platform", role, "rules"] as const,
    programmes: () => ["platform", role, "programmes"] as const,
    timeline: (patientId: string) =>
      ["platform", role, "timeline", patientId] as const,
    carePlans: (patientId: string) =>
      ["platform", role, "care-plans", patientId] as const,
    automationJobs: () => ["platform", role, "automation-jobs"] as const,
    analytics: () => ["platform", role, "analytics"] as const,
  }),
};
