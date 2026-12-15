"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  FileCode2,
  Plus,
  Printer,
  ScanSearch,
  Stethoscope,
  Trash2,
  Users,
} from "lucide-react";

import { PatientBanner } from "@/components/clinical/patient-banner";
import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { QueryStateView } from "@/components/shared/query-state";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { platformApi } from "@/features/platform/api";
import { MriLabPanel } from "@/features/platform/mri-lab-panel";
import { RecoveryCommandPanel } from "@/features/platform/recovery-command-panel";
import {
  exportCarePlanReportPdf,
  exportPatientCompleteReportPdf,
} from "@/features/reports/pdf-exporters";
import { useDebounce } from "@/hooks/use-debounce";
import { Link } from "@/i18n/navigation";
import { ApiClientError } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { hmsApi } from "./api";

export type DoctorSection =
  | "overview"
  | "patients"
  | "mri-lab"
  | "recovery"
  | "care-plans";

interface RxDraftItem {
  medication_name: string;
  dosage: string;
  frequency: string;
  duration_days: number;
}

export function DoctorWorkspace({
  section = "overview",
}: {
  section?: DoctorSection;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [patientFilter, setPatientFilter] = React.useState("");
  const debouncedFilter = useDebounce(patientFilter.trim(), 220);
  const [selectedPatientId, setSelectedPatientId] = React.useState("");
  const [activeTab, setActiveTab] = React.useState<"consult" | "allergy_dx">(
    "consult"
  );

  // Sync optional ?patientId= query parameter from Command Palette cleanly
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paramId = params.get("patientId");
    if (paramId) {
      queueMicrotask(() => setSelectedPatientId(paramId));
    }
  }, []);

  const [complaint, setComplaint] = React.useState("");
  const [subjective, setSubjective] = React.useState("");
  const [objective, setObjective] = React.useState("");
  const [assessment, setAssessment] = React.useState("");
  const [planNote, setPlanNote] = React.useState("");
  const [rxNotes, setRxNotes] = React.useState("");
  const [rxItems, setRxItems] = React.useState<RxDraftItem[]>([
    {
      medication_name: "",
      dosage: "500mg",
      frequency: "Twice daily",
      duration_days: 5,
    },
  ]);

  const [allergen, setAllergen] = React.useState("");
  const [allergySeverity, setAllergySeverity] = React.useState<
    "mild" | "moderate" | "severe"
  >("moderate");
  const [allergyReaction, setAllergyReaction] = React.useState("");
  const [icdCode, setIcdCode] = React.useState("");
  const [dxDescription, setDxDescription] = React.useState("");

  const [careTitle, setCareTitle] = React.useState("Post-Operative Neuro Care Plan");
  const [woundCare, setWoundCare] = React.useState(
    "Keep surgical dressing dry and clean; report redness."
  );
  const [dietInstr, setDietInstr] = React.useState(
    "High-protein soft diet with adequate hydration."
  );
  const [activityInstr, setActivityInstr] = React.useState(
    "Avoid heavy lifting (>3 kg) for 4 weeks."
  );
  const [exerciseInstr, setExerciseInstr] = React.useState(
    "Short supervised indoor walks twice daily."
  );
  const [restInstr, setRestInstr] = React.useState(
    "Elevate head 30 degrees during rest."
  );

  const [fhirJson, setFhirJson] = React.useState<string | null>(null);

  const patientsQuery = useQuery({
    queryKey: queryKeys.hms("doctor").patients(debouncedFilter),
    queryFn: ({ signal }) => hmsApi.listPatients(debouncedFilter, "doctor", signal),
  });
  const appointmentsQuery = useQuery({
    queryKey: queryKeys.hms("doctor").appointments(),
    queryFn: ({ signal }) => hmsApi.listAppointments("doctor", signal),
    enabled: section === "overview",
  });
  const admissionsQuery = useQuery({
    queryKey: queryKeys.hms("doctor").admissions(),
    queryFn: ({ signal }) => hmsApi.listAdmissions("doctor", signal),
    enabled: section === "overview",
  });

  const patients = patientsQuery.data ?? [];
  const activePatientId = selectedPatientId || patients[0]?.id || "";
  const activePatient =
    patients.find((p) => p.id === activePatientId) ?? patients[0] ?? null;

  const emrQuery = useQuery({
    queryKey: queryKeys.hms("doctor").emr(activePatientId),
    queryFn: ({ signal }) => hmsApi.getPatientEmr(activePatientId, "doctor", signal),
    enabled: Boolean(activePatientId) && section !== "overview",
  });

  const carePlansQuery = useQuery({
    queryKey: queryKeys.platform("doctor").carePlans(activePatientId),
    queryFn: ({ signal }) =>
      platformApi.getCarePlans(activePatientId, "doctor", signal),
    enabled: Boolean(activePatientId) && section === "care-plans",
  });

  const consultationMutation = useMutation({
    mutationFn: async () => {
      const enc = await hmsApi.createEncounter({
        patient_id: activePatientId,
        chief_complaint: complaint.trim(),
      });
      await hmsApi.addClinicalNote(enc.id, {
        subjective: subjective.trim(),
        objective: objective.trim() || "Vitals reviewed during consultation.",
        assessment: assessment.trim() || "Clinical evaluation documented.",
        plan: planNote.trim() || "Follow prescribed recovery & review schedule.",
      });
      if (icdCode.trim() && dxDescription.trim()) {
        await hmsApi.addDiagnosis(enc.id, {
          icd10_code: icdCode.trim(),
          description: dxDescription.trim(),
          is_primary: true,
        });
      }
      const validRx = rxItems.filter((it) => it.medication_name.trim().length > 0);
      if (validRx.length > 0) {
        await hmsApi.createPrescription({
          encounter_id: enc.id,
          notes: rxNotes.trim() || undefined,
          items: validRx.map((it) => ({
            medication_name: it.medication_name.trim(),
            dosage: it.dosage.trim() || "As directed",
            frequency: it.frequency.trim() || "Once daily",
            duration_days: Number(it.duration_days) || 5,
          })),
        });
      }
    },
    onSuccess: () => {
      setComplaint("");
      setSubjective("");
      setObjective("");
      setAssessment("");
      setPlanNote("");
      setRxNotes("");
      setIcdCode("");
      setDxDescription("");
      setRxItems([
        {
          medication_name: "",
          dosage: "500mg",
          frequency: "Twice daily",
          duration_days: 5,
        },
      ]);
      pushToast({
        tone: "success",
        title: "Clinical record updated",
        description: "Encounter, SOAP note, and prescription saved to patient EMR.",
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("doctor").emr(activePatientId),
      });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Failed to save clinical record",
        description:
          err instanceof ApiClientError ? err.message : "Verify fields and retry.",
      });
    },
  });

  const allergyMutation = useMutation({
    mutationFn: () =>
      hmsApi.addAllergy(activePatientId, {
        allergen,
        severity: allergySeverity,
        reaction: allergyReaction,
      }),
    onSuccess: () => {
      setAllergen("");
      setAllergyReaction("");
      pushToast({ tone: "success", title: "Allergy recorded" });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("doctor").emr(activePatientId),
      });
    },
  });

  const carePlanMutation = useMutation({
    mutationFn: () =>
      platformApi.createCarePlan({
        patient_id: activePatientId,
        title: careTitle,
        wound_care: woundCare,
        diet_instructions: dietInstr,
        activity_restrictions: activityInstr,
        exercise_plan: exerciseInstr,
        rest_guidance: restInstr,
        tasks: [
          {
            task_type: "wound",
            title_en: "Inspect surgical dressing",
            instructions_en: woundCare,
            schedule_label: "Daily morning",
          },
          {
            task_type: "exercise",
            title_en: "Light recovery walk",
            instructions_en: exerciseInstr,
            schedule_label: "Evening",
          },
        ],
      }),
    onSuccess: () => {
      pushToast({
        tone: "success",
        title: "Care plan approved & published",
        description: "Patient portal updated with multilingual care tasks.",
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").carePlans(activePatientId),
      });
    },
  });

  const emr = emrQuery.data;

  const patientSelectorStrip = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end gap-3 rounded-lg border bg-card p-3.5">
        <div className="min-w-44 flex-1 space-y-1">
          <Label htmlFor="doc-pt-filter">Filter Patient</Label>
          <Input
            id="doc-pt-filter"
            placeholder="Name or MRN..."
            value={patientFilter}
            onChange={(e) => setPatientFilter(e.target.value)}
          />
        </div>
        <div className="min-w-64 flex-1 space-y-1">
          <Label htmlFor="doc-pt-select">Active Patient</Label>
          <select
            id="doc-pt-select"
            className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
            value={activePatientId}
            onChange={(e) => setSelectedPatientId(e.target.value)}
          >
            {patients.map((p) => (
              <option key={p.id} value={p.id}>
                {p.mrn} · {p.full_name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <PatientBanner
        patient={emr?.patient ?? activePatient}
        allergies={emr?.allergies ?? []}
        actions={
          activePatientId && section === "patients" ? (
            <>
              <PdfExportButton
                label="Export Full Report (PDF)"
                variant="default"
                disabled={!emr}
                onExport={async () => {
                  const currentEmr =
                    emr ?? (await hmsApi.getPatientEmr(activePatientId, "doctor"));
                  const [doctors, carePlans, timeline, studies, appointments] =
                    await Promise.all([
                      hmsApi.listDoctors("doctor").catch(() => []),
                      platformApi.getCarePlans(activePatientId, "doctor").catch(() => []),
                      platformApi.getTimeline(activePatientId, "doctor").catch(() => null),
                      platformApi
                        .listStudies()
                        .then((all) => all.filter((s) => s.patient_id === activePatientId))
                        .catch(() => []),
                      hmsApi
                        .listAppointments("doctor")
                        .then((all) => all.filter((a) => a.patient_id === activePatientId))
                        .catch(() => []),
                    ]);
                  return exportPatientCompleteReportPdf({
                    emr: currentEmr,
                    portalLabel: "Doctor Clinical Workspace",
                    doctors,
                    carePlans,
                    timeline,
                    imagingStudies: studies,
                    appointments,
                  });
                }}
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="size-3.5" aria-hidden="true" />
                <span>Print EMR Summary</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={async () => {
                  const bundle = await platformApi.getFhirBundle(activePatientId);
                  setFhirJson(JSON.stringify(bundle, null, 2));
                }}
              >
                <FileCode2 className="size-3.5" aria-hidden="true" />
                <span>HL7 FHIR R4 Bundle</span>
              </Button>
            </>
          ) : null
        }
      />
    </div>
  );

  if (section === "mri-lab") {
    return (
      <div className="space-y-6">
        {patientSelectorStrip}
        <MriLabPanel
          patientId={activePatientId}
          patient={emr?.patient ?? activePatient}
          allergies={emr?.allergies ?? []}
        />
      </div>
    );
  }

  if (section === "recovery") {
    return (
      <div className="space-y-6">
        <PatientBanner
          patient={emr?.patient ?? activePatient}
          allergies={emr?.allergies ?? []}
        />
        <RecoveryCommandPanel
          patientId={activePatientId}
          patient={emr?.patient ?? activePatient}
          allergies={emr?.allergies ?? []}
          onSelectPatient={setSelectedPatientId}
        />
      </div>
    );
  }

  if (section === "care-plans") {
    const existingPlans = carePlansQuery.data ?? [];
    return (
      <div className="space-y-6">
        {patientSelectorStrip}

        <div className="grid gap-6 lg:grid-cols-2">
          <Card id="care-plans">
            <CardHeader>
              <CardTitle>Author Doctor-Approved Care Plan</CardTitle>
              <CardDescription>
                Assign wound care, diet, activity restrictions, and multilingual tasks.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (activePatientId) carePlanMutation.mutate();
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor="cp-title">Care Plan Title</Label>
                  <Input
                    id="cp-title"
                    required
                    value={careTitle}
                    onChange={(e) => setCareTitle(e.target.value)}
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1">
                    <Label htmlFor="cp-wound">Wound Care</Label>
                    <Input
                      id="cp-wound"
                      required
                      value={woundCare}
                      onChange={(e) => setWoundCare(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp-diet">Diet Instructions</Label>
                    <Input
                      id="cp-diet"
                      required
                      value={dietInstr}
                      onChange={(e) => setDietInstr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp-activity">Activity Restrictions</Label>
                    <Input
                      id="cp-activity"
                      required
                      value={activityInstr}
                      onChange={(e) => setActivityInstr(e.target.value)}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="cp-exercise">Exercise Plan</Label>
                    <Input
                      id="cp-exercise"
                      required
                      value={exerciseInstr}
                      onChange={(e) => setExerciseInstr(e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="cp-rest">Rest Guidance</Label>
                  <Input
                    id="cp-rest"
                    required
                    value={restInstr}
                    onChange={(e) => setRestInstr(e.target.value)}
                  />
                </div>
                <Button
                  type="submit"
                  disabled={!activePatientId || carePlanMutation.isPending}
                >
                  Approve &amp; Publish Care Plan
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
              <div>
                <CardTitle>Active Assigned Care Plans ({existingPlans.length})</CardTitle>
                <CardDescription>
                  Published instructions synced to the patient&apos;s multilingual portal.
                </CardDescription>
              </div>
              <PdfExportButton
                label="Export Care Plan PDF"
                disabled={!activePatientId || existingPlans.length === 0}
                onExport={async () => {
                  const doctors = await hmsApi.listDoctors("doctor").catch(() => []);
                  return exportCarePlanReportPdf({
                    patient: emr?.patient ?? activePatient,
                    plans: existingPlans,
                    portalLabel: "Doctor Clinical Workspace",
                    allergies: emr?.allergies ?? [],
                    attendingDoctor: doctors[0] ?? null,
                  });
                }}
              />
            </CardHeader>
            <CardContent className="space-y-3">
              {existingPlans.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  No care plans assigned to this patient yet.
                </p>
              ) : (
                existingPlans.map((plan) => (
                  <div key={plan.id} className="space-y-2 rounded-md border p-3 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-semibold">{plan.title}</span>
                      <StatusPill
                        tone="info"
                        label={`v${plan.version} · ${plan.status}`}
                      />
                    </div>
                    {plan.details && (
                      <div className="space-y-1 text-muted-foreground">
                        <p><strong>Wound:</strong> {plan.details.wound_care}</p>
                        <p><strong>Diet:</strong> {plan.details.diet_instructions}</p>
                        <p><strong>Activity:</strong> {plan.details.activity_restrictions}</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (section === "patients") {
    return (
      <div className="space-y-6">
        {patientSelectorStrip}

        {fhirJson && (
          <Card className="print:hidden">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm">
                HL7 FHIR R4 Patient Bundle Preview
              </CardTitle>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setFhirJson(null)}
              >
                Close
              </Button>
            </CardHeader>
            <CardContent>
              <pre className="max-h-60 overflow-auto rounded-md border bg-muted/40 p-3 text-xs">
                {fhirJson}
              </pre>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-6 lg:grid-cols-12">
          <Card id="patients" className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Longitudinal Patient EMR</CardTitle>
              <CardDescription>
                Inspect diagnoses, append-only SOAP notes, and prescriptions.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <QueryStateView
                isLoading={emrQuery.isPending && Boolean(activePatientId)}
                isError={emrQuery.isError}
                error={emrQuery.error}
                isEmpty={!emr}
                emptyMessage="Select a patient to view their longitudinal record."
                onRetry={() => emrQuery.refetch()}
              >
                {emr && (
                  <div className="space-y-4 text-xs">
                    <div>
                      <h3 className="font-semibold tracking-wide text-muted-foreground uppercase">
                        Diagnoses ({emr.diagnoses.length})
                      </h3>
                      {emr.diagnoses.length === 0 ? (
                        <p className="mt-1 text-muted-foreground">
                          No coded diagnoses recorded.
                        </p>
                      ) : (
                        <ul className="mt-1 space-y-1">
                          {emr.diagnoses.map((d) => (
                            <li key={d.id} className="rounded border px-2.5 py-1.5">
                              <span className="font-mono font-semibold">
                                {d.icd10_code}
                              </span>{" "}
                              — {d.description}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div>
                      <h3 className="font-semibold tracking-wide text-muted-foreground uppercase">
                        Encounters &amp; Append-Only SOAP Notes ({emr.encounters.length})
                      </h3>
                      <div className="mt-1.5 space-y-2">
                        {emr.encounters.length === 0 ? (
                          <p className="text-muted-foreground">
                            No encounters recorded yet.
                          </p>
                        ) : (
                          emr.encounters.map((enc) => (
                            <div
                              key={enc.id}
                              className="space-y-1.5 rounded-md border p-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-semibold">
                                  {enc.chief_complaint}
                                </span>
                                <StatusPill tone="info" label={enc.status} />
                              </div>
                              {enc.notes.map((n) => (
                                <div
                                  key={n.id}
                                  className="rounded bg-muted/40 p-2 text-[11px]"
                                >
                                  <p className="font-semibold">SOAP v{n.version}</p>
                                  <p>
                                    <strong>S:</strong> {n.subjective}
                                  </p>
                                  <p>
                                    <strong>O:</strong> {n.objective}
                                  </p>
                                  <p>
                                    <strong>A:</strong> {n.assessment}
                                  </p>
                                  <p>
                                    <strong>P:</strong> {n.plan}
                                  </p>
                                </div>
                              ))}
                            </div>
                          ))
                        )}
                      </div>
                    </div>

                    <div>
                      <h3 className="font-semibold tracking-wide text-muted-foreground uppercase">
                        Approved Prescriptions ({emr.prescriptions.length})
                      </h3>
                      <div className="mt-1.5 space-y-2">
                        {emr.prescriptions.length === 0 ? (
                          <p className="text-muted-foreground">
                            No active prescriptions.
                          </p>
                        ) : (
                          emr.prescriptions.map((rx) => (
                            <div key={rx.id} className="rounded-md border p-2.5">
                              {rx.items.map((it) => (
                                <div key={it.id}>
                                  <span className="font-medium">
                                    {it.medication_name}
                                  </span>{" "}
                                  — {it.dosage} · {it.frequency} ({it.duration_days}d)
                                </div>
                              ))}
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </QueryStateView>
            </CardContent>
          </Card>

          <Card className="print:hidden lg:col-span-7">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Clinical Documentation &amp; Orders</CardTitle>
                  <CardDescription>
                    Append-only SOAP consultations, allergies, ICD-10 diagnoses, and multi-item Rx.
                  </CardDescription>
                </div>
                <div
                  className="flex flex-wrap gap-1.5"
                  role="tablist"
                  aria-label="Clinical authoring tabs"
                >
                  {(
                    [
                      ["consult", "Consultation & Rx"],
                      ["allergy_dx", "Allergies"],
                    ] as const
                  ).map(([tabKey, label]) => (
                    <button
                      key={tabKey}
                      type="button"
                      role="tab"
                      aria-selected={activeTab === tabKey}
                      onClick={() => setActiveTab(tabKey)}
                      className={cn(
                        "rounded-md border px-3 py-1.5 text-xs font-medium transition-colors",
                        activeTab === tabKey
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card text-muted-foreground hover:text-foreground"
                      )}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {activeTab === "consult" ? (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (activePatientId) consultationMutation.mutate();
                  }}
                >
                  <div className="space-y-1">
                    <Label htmlFor="doc-complaint">Chief Complaint</Label>
                    <Input
                      id="doc-complaint"
                      required
                      placeholder="e.g., Post-operative craniotomy follow-up"
                      value={complaint}
                      onChange={(e) => setComplaint(e.target.value)}
                    />
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="doc-subjective">Subjective (S)</Label>
                      <Input
                        id="doc-subjective"
                        required
                        placeholder="Mild headache, afebrile"
                        value={subjective}
                        onChange={(e) => setSubjective(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-objective">Objective (O)</Label>
                      <Input
                        id="doc-objective"
                        placeholder="GCS 15/15, wound clean and dry"
                        value={objective}
                        onChange={(e) => setObjective(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-assessment">Assessment (A)</Label>
                      <Input
                        id="doc-assessment"
                        placeholder="Recovering satisfactorily"
                        value={assessment}
                        onChange={(e) => setAssessment(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="doc-plan">Plan (P)</Label>
                      <Input
                        id="doc-plan"
                        placeholder="Continue recovery schedule"
                        value={planNote}
                        onChange={(e) => setPlanNote(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="space-y-1">
                      <Label htmlFor="doc-icd">ICD-10 Code (optional)</Label>
                      <Input
                        id="doc-icd"
                        placeholder="e.g., Z48.8"
                        value={icdCode}
                        onChange={(e) => setIcdCode(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor="doc-dx">Diagnosis Description (optional)</Label>
                      <Input
                        id="doc-dx"
                        placeholder="Post-surgical aftercare"
                        value={dxDescription}
                        onChange={(e) => setDxDescription(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="space-y-2 rounded-md border p-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">Prescription Items</span>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() =>
                          setRxItems((prev) => [
                            ...prev,
                            {
                              medication_name: "",
                              dosage: "500mg",
                              frequency: "Twice daily",
                              duration_days: 5,
                            },
                          ])
                        }
                      >
                        <Plus className="size-3.5" aria-hidden="true" />
                        <span>Add Medicine</span>
                      </Button>
                    </div>
                    {rxItems.map((item, idx) => (
                      <div key={idx} className="grid gap-2 sm:grid-cols-12">
                        <Input
                          aria-label={`Medication ${idx + 1} name`}
                          placeholder="Medication name"
                          className="sm:col-span-4"
                          value={item.medication_name}
                          onChange={(e) =>
                            setRxItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, medication_name: e.target.value }
                                  : row
                              )
                            )
                          }
                        />
                        <Input
                          aria-label={`Medication ${idx + 1} dosage`}
                          placeholder="Dosage"
                          className="sm:col-span-2"
                          value={item.dosage}
                          onChange={(e) =>
                            setRxItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, dosage: e.target.value } : row
                              )
                            )
                          }
                        />
                        <Input
                          aria-label={`Medication ${idx + 1} frequency`}
                          placeholder="Frequency"
                          className="sm:col-span-3"
                          value={item.frequency}
                          onChange={(e) =>
                            setRxItems((prev) =>
                              prev.map((row, i) =>
                                i === idx ? { ...row, frequency: e.target.value } : row
                              )
                            )
                          }
                        />
                        <Input
                          aria-label={`Medication ${idx + 1} duration days`}
                          type="number"
                          min={1}
                          max={180}
                          className="sm:col-span-2"
                          value={item.duration_days}
                          onChange={(e) =>
                            setRxItems((prev) =>
                              prev.map((row, i) =>
                                i === idx
                                  ? { ...row, duration_days: Number(e.target.value) || 1 }
                                  : row
                              )
                            )
                          }
                        />
                        {rxItems.length > 1 && (
                          <Button
                            type="button"
                            size="icon"
                            variant="ghost"
                            aria-label={`Remove medication ${idx + 1}`}
                            className="sm:col-span-1"
                            onClick={() =>
                              setRxItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                          >
                            <Trash2 className="size-4 text-destructive" aria-hidden="true" />
                          </Button>
                        )}
                      </div>
                    ))}
                    <Input
                      aria-label="Prescription pharmacist instructions"
                      placeholder="Additional prescription notes (optional)"
                      value={rxNotes}
                      onChange={(e) => setRxNotes(e.target.value)}
                    />
                  </div>

                  <Button
                    type="submit"
                    disabled={consultationMutation.isPending || !activePatientId}
                  >
                    Save Consultation &amp; Issue Prescription
                  </Button>
                </form>
              ) : (
                <form
                  className="space-y-3"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (activePatientId) allergyMutation.mutate();
                  }}
                >
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor="allergy-name">Allergen</Label>
                      <Input
                        id="allergy-name"
                        required
                        placeholder="e.g., Penicillin"
                        value={allergen}
                        onChange={(e) => setAllergen(e.target.value)}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="allergy-severity">Severity</Label>
                      <select
                        id="allergy-severity"
                        value={allergySeverity}
                        onChange={(e) =>
                          setAllergySeverity(
                            e.target.value as "mild" | "moderate" | "severe"
                          )
                        }
                        className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                      >
                        <option value="mild">Mild</option>
                        <option value="moderate">Moderate</option>
                        <option value="severe">Severe</option>
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor="allergy-reaction">Observed Clinical Reaction</Label>
                    <Input
                      id="allergy-reaction"
                      required
                      placeholder="e.g., Urticarial rash"
                      value={allergyReaction}
                      onChange={(e) => setAllergyReaction(e.target.value)}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={!activePatientId || allergyMutation.isPending}
                  >
                    Record Verified Allergy
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // Overview hub
  const doctorModules = [
    {
      href: "/doctor/patients",
      title: "Patients & EMR",
      desc: "Longitudinal patient chart, SOAP notes, diagnoses, allergies & prescriptions.",
      icon: Users,
    },
    {
      href: "/doctor/mri-lab",
      title: "Brain Tumour AI Lab",
      desc: "Private MRI vault upload, adapter registry & clinician review gate.",
      icon: ScanSearch,
    },
    {
      href: "/doctor/recovery",
      title: "Recovery Command",
      desc: "Alerts queue, telemetry trends, acknowledge/escalate/resolve actions.",
      icon: Activity,
    },
    {
      href: "/doctor/care-plans",
      title: "Care Plans",
      desc: "Author wound care, diet, mobility & multilingual recovery tasks.",
      icon: Stethoscope,
    },
  ];

  const scheduled = (appointmentsQuery.data ?? []).filter(
    (a) => a.status === "scheduled"
  );

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader>
            <CardDescription>Hospital Patients</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{patients.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Scheduled Appointments</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{scheduled.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Active Inpatient Admissions</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {(admissionsQuery.data ?? []).filter((a) => a.status === "admitted").length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {doctorModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="group rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
            >
              <div className="flex items-center justify-between">
                <Icon className="size-4 text-primary" aria-hidden="true" />
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-semibold">{mod.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{mod.desc}</p>
            </Link>
          );
        })}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming Scheduled Consultations</CardTitle>
          <CardDescription>
            Quick snapshot of today&apos;s doctor queue.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {scheduled.length === 0 ? (
            <p className="text-sm text-muted-foreground">No upcoming consultations.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {scheduled.slice(0, 6).map((a) => (
                <div
                  key={a.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                >
                  <div>
                    <p className="font-semibold">{a.reason}</p>
                    <p className="text-muted-foreground tabular-nums">
                      {new Date(a.scheduled_start).toLocaleString()}
                    </p>
                  </div>
                  <Link
                    href={`/doctor/patients?patientId=${encodeURIComponent(a.patient_id)}`}
                    className="inline-flex h-8 items-center rounded-md border bg-background px-2.5 font-medium hover:bg-muted"
                  >
                    Open EMR
                  </Link>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
