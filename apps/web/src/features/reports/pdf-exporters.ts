import {
  type AdmissionRecord,
  type AppointmentRecord,
  type AuditLogEntry,
  type DepartmentRecord,
  type DoctorRecord,
  type InvoiceRecord,
  type PatientEmrResponse,
  type PatientRecord,
  type QueueRecord,
  type StaffUserRecord,
  type WardRecord,
} from "@/features/hms/api";
import {
  type AnalyticsOverviewResponse,
  type CarePlanItem,
  type ClinicalRuleItem,
  type ImagingStudyItem,
  type ModelRegistryItem,
  type RecoveryCommandResponse,
  type ReleasedImagingReport,
  type TimelineResponse,
  platformApi,
} from "@/features/platform/api";
import { subtractMoney } from "@/lib/currency";
import {
  blobUrlToDataUrl,
  computeAgeLabel,
  createPdfReport,
  drawCalloutBox,
  drawImagePair,
  drawKeyValueGrid,
  drawPatientIdentityBlock,
  drawSectionTitle,
  drawTable,
  finalizeAndSavePdf,
  formatPdfDate,
  formatPdfDateTime,
  type PdfReportContext,
} from "@/lib/pdf-report";

export interface ExportResult {
  regNo: string;
  filename: string;
}

function appendEmrSections(ctx: PdfReportContext, emr: PatientEmrResponse, doctors: DoctorRecord[]) {
  const doctorById = new Map(doctors.map((d) => [d.id, d]));

  drawSectionTitle(ctx, `Coded Diagnoses (${emr.diagnoses.length})`);
  if (emr.diagnoses.length === 0) {
    drawCalloutBox(ctx, "Diagnoses", ["No coded ICD-10 diagnoses recorded for this patient."]);
  } else {
    drawTable(
      ctx,
      [["ICD-10 Code", "Diagnosis Description", "Classification", "Recorded Date"]],
      emr.diagnoses.map((d) => [
        d.icd10_code,
        d.description,
        d.is_primary ? "Primary" : "Secondary",
        formatPdfDateTime(d.created_at),
      ])
    );
  }

  drawSectionTitle(ctx, `Clinical Encounters & SOAP Notes (${emr.encounters.length})`);
  if (emr.encounters.length === 0) {
    drawCalloutBox(ctx, "Encounters", ["No clinical encounters documented yet."]);
  } else {
    for (const enc of emr.encounters) {
      drawCalloutBox(
        ctx,
        `Encounter: ${enc.chief_complaint} (${enc.status.toUpperCase()} · ${formatPdfDateTime(enc.started_at)})`,
        enc.notes.length === 0
          ? ["No SOAP notes attached to this encounter."]
          : enc.notes.flatMap((n) => [
              `SOAP v${n.version}${n.created_at ? ` (${formatPdfDateTime(n.created_at)})` : ""}`,
              `S (Subjective): ${n.subjective}`,
              `O (Objective): ${n.objective}`,
              `A (Assessment): ${n.assessment}`,
              `P (Plan): ${n.plan}`,
            ]),
        "info"
      );
    }
  }

  drawSectionTitle(ctx, `Approved Prescriptions (${emr.prescriptions.length})`);
  if (emr.prescriptions.length === 0) {
    drawCalloutBox(ctx, "Prescriptions", ["No prescriptions issued."]);
  } else {
    const rxRows: string[][] = [];
    for (const rx of emr.prescriptions) {
      for (const item of rx.items) {
        rxRows.push([
          formatPdfDate(rx.issued_at),
          rx.status.toUpperCase(),
          item.medication_name,
          item.dosage,
          item.frequency,
          `${item.duration_days} day(s)`,
          item.instructions ?? rx.notes ?? "—",
        ]);
      }
    }
    drawTable(
      ctx,
      [["Issued", "Status", "Medication", "Dosage", "Frequency", "Duration", "Instructions / Notes"]],
      rxRows
    );
  }

  drawSectionTitle(ctx, `Inpatient Admissions & Discharge Summaries (${emr.admissions.length})`);
  if (emr.admissions.length === 0) {
    drawCalloutBox(ctx, "Admissions", ["No inpatient admission history on record."]);
  } else {
    drawTable(
      ctx,
      [["Admitted", "Discharged", "Status", "Attending Doctor", "Reason & Discharge Summary"]],
      emr.admissions.map((adm) => {
        const docInfo = adm.admitting_doctor_id ? doctorById.get(adm.admitting_doctor_id) : undefined;
        return [
          formatPdfDateTime(adm.admitted_at),
          adm.discharged_at ? formatPdfDateTime(adm.discharged_at) : "Active Inpatient",
          adm.status.toUpperCase(),
          docInfo ? `${docInfo.full_name} (${docInfo.registration_no})` : "—",
          `${adm.admission_reason}${adm.discharge_summary ? ` | Discharge: ${adm.discharge_summary}` : ""}`,
        ];
      })
    );
  }
}

function appendCarePlansSection(ctx: PdfReportContext, plans: CarePlanItem[]) {
  drawSectionTitle(ctx, `Doctor-Approved Care Plans (${plans.length})`);
  if (plans.length === 0) {
    drawCalloutBox(ctx, "Care Plans", ["No care plans assigned to this patient yet."]);
    return;
  }
  for (const plan of plans) {
    const lines: string[] = [];
    if (plan.details) {
      lines.push(`Wound Care: ${plan.details.wound_care}`);
      lines.push(`Diet Instructions: ${plan.details.diet_instructions}`);
      lines.push(`Activity Restrictions: ${plan.details.activity_restrictions}`);
      lines.push(`Exercise Plan: ${plan.details.exercise_plan}`);
      lines.push(`Rest Guidance: ${plan.details.rest_guidance}`);
    }
    drawCalloutBox(ctx, `${plan.title} (v${plan.version} · ${plan.status.toUpperCase()})`, lines, "info");

    if (plan.tasks.length > 0) {
      drawTable(
        ctx,
        [["Task Type", "Task Title", "Instructions", "Schedule", "Today's Status"]],
        plan.tasks.map((t) => [
          t.task_type.toUpperCase(),
          t.title_i18n.en ?? Object.values(t.title_i18n)[0] ?? "—",
          t.instructions_i18n.en ?? Object.values(t.instructions_i18n)[0] ?? "—",
          t.schedule_label,
          t.is_completed_today ? "Completed" : "Pending",
        ])
      );
    }
  }
}

function appendTimelineSection(ctx: PdfReportContext, timeline: TimelineResponse) {
  drawSectionTitle(ctx, `Post-Operative Recovery Check-Ins (${timeline.checkins.length})`);
  if (timeline.checkins.length === 0) {
    drawCalloutBox(ctx, "Recovery Check-Ins", ["No post-operative check-ins recorded yet."]);
  } else {
    drawTable(
      ctx,
      [["Measured At", "Pain", "Fatigue", "Wound", "Temp (C)", "SpO2 (%)", "HR (bpm)", "Med Taken", "Symptoms / Notes"]],
      timeline.checkins.map((ci) => [
        formatPdfDateTime(ci.measured_at),
        `${ci.pain_score}/10`,
        `${ci.fatigue_score}/10`,
        ci.wound_status.replace(/_/g, " "),
        ci.vitals.temperature_c ?? "—",
        ci.vitals.spo2_percent ?? "—",
        ci.vitals.heart_rate_bpm ?? "—",
        ci.medication_taken ? "Yes" : "No",
        [ci.symptoms.join(", "), ci.notes].filter(Boolean).join(" | ") || "—",
      ])
    );
  }

  drawSectionTitle(ctx, `Recovery Clinical Alerts (${timeline.alerts.length})`);
  if (timeline.alerts.length === 0) {
    drawCalloutBox(ctx, "Clinical Alerts", ["No recovery alerts triggered."]);
  } else {
    drawTable(
      ctx,
      [["Created At", "Severity", "Status", "Trigger Summary"]],
      timeline.alerts.map((a) => [
        formatPdfDateTime(a.created_at),
        a.severity.toUpperCase(),
        a.status.toUpperCase(),
        a.trigger_summary,
      ])
    );
  }
}

/**
 * 1. Complete Longitudinal Patient Health & Clinical Dossier PDF
 * Used in Doctor EMR (/doctor/patients) & Patient Overview (/patient)
 */
export async function exportPatientCompleteReportPdf(params: {
  emr: PatientEmrResponse;
  portalLabel: string;
  doctors?: DoctorRecord[];
  carePlans?: CarePlanItem[];
  timeline?: TimelineResponse | null;
  imagingStudies?: ImagingStudyItem[];
  releasedImaging?: ReleasedImagingReport[];
  appointments?: AppointmentRecord[];
  invoices?: InvoiceRecord[];
}): Promise<ExportResult> {
  const {
    emr,
    portalLabel,
    doctors = [],
    carePlans = [],
    timeline = null,
    imagingStudies = [],
    releasedImaging = [],
    appointments = [],
    invoices = [],
  } = params;

  const doctorById = new Map(doctors.map((d) => [d.id, d]));
  const primaryAdmDoctor = emr.admissions.find((a) => a.admitting_doctor_id)?.admitting_doctor_id;
  const attendingDoctor = (primaryAdmDoctor ? doctorById.get(primaryAdmDoctor) : undefined) ?? doctors[0] ?? null;

  const ctx = await createPdfReport({
    category: "EMR",
    title: "Comprehensive Patient Medical Record & Clinical Report",
    subtitle: `Longitudinal Electronic Medical Record (EMR), Prescriptions, Care Plans, Recovery & Diagnostics for ${emr.patient.full_name} (${emr.patient.mrn})`,
    portalLabel,
  });

  drawPatientIdentityBlock(ctx, emr.patient, emr.allergies, attendingDoctor);
  appendEmrSections(ctx, emr, doctors);

  if (imagingStudies.length > 0) {
    drawSectionTitle(ctx, `Diagnostic MRI & AI Evaluation Studies (${imagingStudies.length})`);
    drawTable(
      ctx,
      [["Study Date", "Modality / Part", "Clinical Indication", "AI Result & Confidence", "Clinician Sign-Off"]],
      imagingStudies.map((s) => {
        const job = s.inference_jobs[0];
        const pred = job?.prediction;
        const payload = pred?.probabilities;
        const conf = typeof payload?.confidence === "number" ? `${(payload.confidence * 100).toFixed(1)}%` : "—";
        const aiText = pred
          ? `${payload?.display_label ?? pred.predicted_class ?? "Evaluated"} (${conf})${
              typeof payload?.estimated_volume_cm3 === "number"
                ? ` · Vol ${payload.estimated_volume_cm3.toFixed(2)} cm3`
                : ""
            }`
          : job?.error_message ?? s.status;
        const revText = job?.review
          ? `${job.review.decision.toUpperCase()}: ${job.review.review_notes}`
          : "Pending review";
        return [
          formatPdfDateTime(s.created_at),
          `${s.modality} (${s.body_part})`,
          s.clinical_indication,
          aiText,
          revText,
        ];
      })
    );
  } else if (releasedImaging.length > 0) {
    drawSectionTitle(ctx, `Clinician-Released Imaging Reports (${releasedImaging.length})`);
    drawTable(
      ctx,
      [["Reviewed At", "Modality", "Clinical Indication", "Decision", "Clinician Notes"]],
      releasedImaging.map((r) => [
        formatPdfDateTime(r.reviewed_at),
        r.modality,
        r.clinical_indication,
        r.decision.toUpperCase(),
        r.review_notes,
      ])
    );
  }

  if (carePlans.length > 0) {
    appendCarePlansSection(ctx, carePlans);
  }

  if (timeline) {
    appendTimelineSection(ctx, timeline);
  }

  if (appointments.length > 0) {
    drawSectionTitle(ctx, `Scheduled & Past Appointments (${appointments.length})`);
    drawTable(
      ctx,
      [["Date & Time", "Doctor", "Visit Reason", "Status"]],
      appointments.map((a) => {
        const doc = doctorById.get(a.doctor_id);
        return [
          formatPdfDateTime(a.scheduled_start),
          doc ? `${doc.full_name} (${doc.department_name})` : a.doctor_id,
          a.reason,
          a.status.toUpperCase(),
        ];
      })
    );
  }

  if (invoices.length > 0) {
    drawSectionTitle(ctx, `Billing & Invoice Summary (${invoices.length})`);
    drawTable(
      ctx,
      [["Invoice No.", "Issued Date", "Subtotal", "Tax", "Total", "Paid", "Due", "Status"]],
      invoices.map((inv) => [
        inv.invoice_number,
        formatPdfDate(inv.created_at),
        `INR ${inv.subtotal}`,
        `INR ${inv.tax_amount}`,
        `INR ${inv.total_amount}`,
        `INR ${inv.paid_amount}`,
        `INR ${subtractMoney(inv.total_amount, inv.paid_amount)}`,
        inv.status.toUpperCase(),
      ])
    );
  }

  return finalizeAndSavePdf(ctx, `caresense-emr-${emr.patient.mrn}-${emr.patient.full_name}`);
}

/**
 * 2. Brain MRI & AI Clinical Evaluation Report PDF (Doctor MRI Lab)
 */
export async function exportMriStudyReportPdf(params: {
  study: ImagingStudyItem;
  patient: PatientRecord | null;
  allergies?: { id: string; allergen: string; severity: string; reaction: string }[];
  doctors?: DoctorRecord[];
  portalLabel?: string;
}): Promise<ExportResult> {
  const { study, patient, allergies = [], doctors = [], portalLabel = "Brain Tumour AI Lab" } = params;
  const file = study.files[0];
  const latestJob = study.inference_jobs[0];
  const prediction = latestJob?.prediction;
  const review = latestJob?.review;

  const ctx = await createPdfReport({
    category: "MRI",
    title: "Brain MRI & AI Decision-Support Radiology Report",
    subtitle: `${study.modality} (${study.body_part}) · Indication: ${study.clinical_indication}`,
    portalLabel,
  });

  if (patient) {
    drawPatientIdentityBlock(ctx, patient, allergies, doctors[0] ?? null);
  }

  drawSectionTitle(ctx, "Imaging Study & Integrity Metadata");
  drawKeyValueGrid(ctx, [
    { label: "Study ID", value: study.id },
    { label: "Modality / Anatomy", value: `${study.modality} — ${study.body_part}` },
    { label: "Clinical Indication", value: study.clinical_indication },
    { label: "Study Status", value: study.status.toUpperCase() },
    { label: "Acquired / Uploaded", value: formatPdfDateTime(study.created_at) },
    {
      label: "Image File",
      value: file
        ? `${file.width}x${file.height}px · ${file.mime_type} · ${(file.file_size / 1024).toFixed(1)} KB`
        : "No file attached",
    },
    { label: "SHA-256 Checksum", value: file?.sha256_checksum ?? "—" },
    { label: "Inference Job", value: latestJob ? `${latestJob.status.toUpperCase()} (${latestJob.id.slice(0, 8)})` : "Not run" },
  ]);

  // Fetch protected slice & overlay images if present
  if (file) {
    const controller = new AbortController();
    let sliceBlobUrl: string | null = null;
    let overlayBlobUrl: string | null = null;
    try {
      sliceBlobUrl = await platformApi.getProtectedImageUrl(file.id, controller.signal);
      const sliceDataUrl = await blobUrlToDataUrl(sliceBlobUrl);
      let overlayDataUrl: string | null = null;
      if (latestJob?.id && prediction?.probabilities?.overlay_available) {
        try {
          overlayBlobUrl = await platformApi.getInferenceOverlayUrl(latestJob.id, controller.signal);
          overlayDataUrl = await blobUrlToDataUrl(overlayBlobUrl);
        } catch {
          overlayDataUrl = null;
        }
      }
      if (sliceDataUrl || overlayDataUrl) {
        drawSectionTitle(ctx, "Diagnostic MRI Slice & Segmentation Overlay");
        drawImagePair(
          ctx,
          "Uploaded MRI Slice",
          sliceDataUrl,
          "U-Net Tumor Mask Overlay",
          overlayDataUrl
        );
      }
    } catch {
      // Proceed cleanly even if protected image cannot be embedded
    } finally {
      if (sliceBlobUrl) URL.revokeObjectURL(sliceBlobUrl);
      if (overlayBlobUrl) URL.revokeObjectURL(overlayBlobUrl);
    }
  }

  if (prediction) {
    const payload = prediction.probabilities ?? {};
    const confidence = typeof payload.confidence === "number" ? `${(payload.confidence * 100).toFixed(1)}%` : "—";
    drawSectionTitle(ctx, "AI Model Classification & Volumetric Findings");
    drawKeyValueGrid(ctx, [
      { label: "Primary Classification", value: payload.display_label ?? prediction.predicted_class ?? "Unclassified" },
      { label: "Confidence Score", value: confidence },
      { label: "Tumor Detection Flag", value: payload.tumor_detected ? "TUMOR DETECTED" : "NO TUMOR DETECTED" },
      {
        label: "U-Net Est. Volume",
        value: typeof payload.estimated_volume_cm3 === "number" ? `~${payload.estimated_volume_cm3.toFixed(2)} cm3` : "—",
      },
      { label: "Tumor Area (px)", value: typeof payload.tumor_area_px === "number" ? String(payload.tumor_area_px) : "—" },
      { label: "Model Conflict Flag", value: payload.conflict_detected ? "CONFLICT DETECTED — Review carefully" : "No conflict" },
    ]);

    const scores = payload.scores ?? {};
    if (Object.keys(scores).length > 0) {
      drawTable(
        ctx,
        [["Tumor Class", "Model Probability (%)"]],
        Object.entries(scores).map(([cls, val]) => [cls, `${(Number(val) * 100).toFixed(2)}%`])
      );
    }

    if (payload.ai_evaluation) {
      const ev = payload.ai_evaluation;
      drawCalloutBox(
        ctx,
        `AI Clinical Evaluation (${ev.provider} · ${ev.model_used})`,
        [
          `Summary: ${ev.summary}`,
          `Classification Assessment: ${ev.classification_assessment}`,
          `Imaging Observations: ${ev.imaging_observations}`,
          ...(ev.recommended_next_steps?.length
            ? [`Recommended Next Steps: ${ev.recommended_next_steps.join(" | ")}`]
            : []),
        ],
        "info"
      );
    }

    drawCalloutBox(ctx, "Uncertainty & Model Limitation Note", [prediction.uncertainty_note, prediction.disclaimer_text]);
  }

  drawSectionTitle(ctx, "Clinician Verification & Sign-Off");
  if (review) {
    drawKeyValueGrid(ctx, [
      { label: "Clinician Decision", value: review.decision.toUpperCase() },
      { label: "Released to Patient", value: review.released_to_patient ? "Yes" : "No (Clinician-only)" },
      { label: "Reviewed Timestamp", value: formatPdfDateTime(review.reviewed_at) },
      { label: "Clinician Notes", value: review.review_notes },
    ]);
  } else {
    drawCalloutBox(ctx, "Pending Clinician Sign-Off", [
      "This study has not yet received formal clinician sign-off.",
    ]);
  }

  const slugName = patient ? `${patient.mrn}-${patient.full_name}` : study.id.slice(0, 8);
  return finalizeAndSavePdf(ctx, `caresense-mri-report-${slugName}`);
}

/**
 * 3. Post-Operative Recovery & Vitals Report PDF
 */
export async function exportRecoveryReportPdf(params: {
  patient: PatientRecord | null;
  timeline: TimelineResponse | null;
  portalLabel: string;
  programmes?: {
    id: string;
    protocol_name: string;
    monitoring_instructions: string;
    status: string;
    start_date?: string;
    expected_end_date?: string;
  }[];
  commandCohort?: RecoveryCommandResponse | null;
  allergies?: { id: string; allergen: string; severity: string; reaction: string }[];
}): Promise<ExportResult> {
  const { patient, timeline, portalLabel, programmes = [], commandCohort = null, allergies = [] } = params;

  const ctx = await createPdfReport({
    category: "REC",
    title: "Post-Operative Recovery Telemetry & Alert Report",
    subtitle: patient
      ? `Continuous Recovery Check-Ins, Vitals & Clinical Rules Alerts for ${patient.full_name} (${patient.mrn})`
      : "Post-Operative Recovery Command Centre Cohort & Telemetry Summary",
    portalLabel,
  });

  if (patient) {
    drawPatientIdentityBlock(ctx, patient, allergies);
  }

  if (programmes.length > 0) {
    drawSectionTitle(ctx, `Enrolled Recovery Programmes (${programmes.length})`);
    drawTable(
      ctx,
      [["Protocol Name", "Status", "Start Date", "Expected End", "Monitoring Instructions"]],
      programmes.map((p) => [
        p.protocol_name,
        p.status.toUpperCase(),
        formatPdfDate(p.start_date),
        formatPdfDate(p.expected_end_date),
        p.monitoring_instructions,
      ])
    );
  }

  if (commandCohort) {
    drawSectionTitle(ctx, "Hospital Recovery Command Centre Summary");
    drawKeyValueGrid(ctx, [
      { label: "Active Programmes", value: String(commandCohort.active_programmes) },
      { label: "Missed Check-Ins", value: String(commandCohort.missed_checkins_count) },
      { label: "Open Clinical Alerts", value: String(commandCohort.open_alerts_count) },
      { label: "Monitored Patients", value: String(commandCohort.patients.length) },
    ]);

    if (commandCohort.patients.length > 0) {
      drawTable(
        ctx,
        [["MRN", "Patient Name", "Protocol", "Check-In Status", "Last Check-In"]],
        commandCohort.patients.map((pt) => [
          pt.mrn,
          pt.patient_name,
          pt.protocol_name,
          pt.checkin_status.replace(/_/g, " ").toUpperCase(),
          formatPdfDateTime(pt.last_checkin_at),
        ])
      );
    }
  }

  if (timeline) {
    appendTimelineSection(ctx, timeline);
  }

  const slug = patient ? `caresense-recovery-${patient.mrn}` : "caresense-recovery-command";
  return finalizeAndSavePdf(ctx, slug);
}

/**
 * 4. Doctor-Approved Care Plan (& Optional Prescriptions) PDF
 */
export async function exportCarePlanReportPdf(params: {
  patient: PatientRecord | null;
  plans: CarePlanItem[];
  portalLabel: string;
  prescriptions?: PatientEmrResponse["prescriptions"];
  allergies?: { id: string; allergen: string; severity: string; reaction: string }[];
  attendingDoctor?: DoctorRecord | null;
}): Promise<ExportResult> {
  const { patient, plans, portalLabel, prescriptions = [], allergies = [], attendingDoctor = null } = params;

  const ctx = await createPdfReport({
    category: "CPN",
    title: "Doctor-Approved Care Plan & Daily Recovery Schedule",
    subtitle: patient
      ? `Personalised Post-Operative Care Guidance & Tasks for ${patient.full_name} (${patient.mrn})`
      : "Post-Operative Care Plan & Daily Recovery Instructions",
    portalLabel,
  });

  if (patient) {
    drawPatientIdentityBlock(ctx, patient, allergies, attendingDoctor);
  }

  appendCarePlansSection(ctx, plans);

  if (prescriptions.length > 0) {
    drawSectionTitle(ctx, `Approved Prescriptions (${prescriptions.length})`);
    const rows: string[][] = [];
    for (const rx of prescriptions) {
      for (const it of rx.items) {
        rows.push([
          formatPdfDate(rx.issued_at),
          rx.status.toUpperCase(),
          it.medication_name,
          it.dosage,
          it.frequency,
          `${it.duration_days} day(s)`,
          it.instructions ?? rx.notes ?? "—",
        ]);
      }
    }
    drawTable(ctx, [["Issued", "Status", "Medication", "Dosage", "Frequency", "Duration", "Instructions"]], rows);
  }

  const slug = patient ? `caresense-care-plan-${patient.mrn}` : "caresense-care-plan";
  return finalizeAndSavePdf(ctx, slug);
}

/**
 * 5a. Official Billing Payment Receipt PDF (Single Invoice)
 */
export async function exportInvoiceReceiptPdf(params: {
  invoice: InvoiceRecord;
  patientName: string;
  patientMrn?: string;
  portalLabel: string;
}): Promise<ExportResult> {
  const { invoice, patientName, patientMrn, portalLabel } = params;
  const due = subtractMoney(invoice.total_amount, invoice.paid_amount);

  const ctx = await createPdfReport({
    category: "INV",
    title: `Official Hospital Billing Receipt — ${invoice.invoice_number}`,
    subtitle: `Itemized Tax & Settlement Summary for ${patientName}`,
    portalLabel,
  });

  drawSectionTitle(ctx, "Patient & Invoice Details");
  drawKeyValueGrid(ctx, [
    { label: "Invoice Number", value: invoice.invoice_number },
    { label: "Invoice Status", value: invoice.status.toUpperCase() },
    { label: "Patient Name", value: patientName },
    { label: "Patient MRN", value: patientMrn ?? "—" },
    { label: "Issued Timestamp", value: formatPdfDateTime(invoice.created_at) },
    { label: "Currency", value: "INR (Indian Rupee)" },
  ]);

  drawSectionTitle(ctx, "Financial Breakdown");
  drawTable(
    ctx,
    [["Charge Component", "Amount (INR)"]],
    [
      ["Subtotal", `INR ${invoice.subtotal}`],
      ["Applicable Tax", `INR ${invoice.tax_amount}`],
      ["Total Billed Amount", `INR ${invoice.total_amount}`],
      ["Total Amount Paid", `INR ${invoice.paid_amount}`],
      ["Outstanding Balance Due", `INR ${due}`],
    ]
  );

  return finalizeAndSavePdf(ctx, `caresense-receipt-${invoice.invoice_number}`);
}

/**
 * 5b. Billing Ledger PDF (All Invoices)
 */
export async function exportBillingLedgerPdf(params: {
  invoices: InvoiceRecord[];
  patientNameById: Map<string, string>;
  portalLabel: string;
}): Promise<ExportResult> {
  const { invoices, patientNameById, portalLabel } = params;
  const ctx = await createPdfReport({
    category: "BIL",
    title: "Hospital Billing & Revenue Ledger Report",
    subtitle: `Complete summary of ${invoices.length} hospital invoice(s) and settlement statuses`,
    portalLabel,
  });

  const paidCount = invoices.filter((i) => i.status === "paid").length;
  drawSectionTitle(ctx, "Billing Ledger Summary");
  drawKeyValueGrid(ctx, [
    { label: "Total Invoices", value: String(invoices.length) },
    { label: "Fully Settled", value: String(paidCount) },
    { label: "Pending / Partial", value: String(invoices.length - paidCount) },
    { label: "Currency", value: "INR" },
  ]);

  drawSectionTitle(ctx, "Invoice Records");
  drawTable(
    ctx,
    [["Invoice No.", "Patient", "Issued", "Subtotal", "Tax", "Total", "Paid", "Due", "Status"]],
    invoices.map((inv) => [
      inv.invoice_number,
      patientNameById.get(inv.patient_id) ?? inv.patient_id,
      formatPdfDate(inv.created_at),
      `INR ${inv.subtotal}`,
      `INR ${inv.tax_amount}`,
      `INR ${inv.total_amount}`,
      `INR ${inv.paid_amount}`,
      `INR ${subtractMoney(inv.total_amount, inv.paid_amount)}`,
      inv.status.toUpperCase(),
    ])
  );

  return finalizeAndSavePdf(ctx, "caresense-billing-ledger");
}

/**
 * 6a. Registered Patients Directory PDF (Receptionist)
 */
export async function exportPatientDirectoryPdf(params: {
  patients: PatientRecord[];
  sexFilter: string;
  searchQuery: string;
  portalLabel?: string;
}): Promise<ExportResult> {
  const { patients, sexFilter, searchQuery, portalLabel = "Receptionist & Front Desk" } = params;
  const ctx = await createPdfReport({
    category: "PAT",
    title: "Registered Hospital Patient Directory Report",
    subtitle: `Active directory export (${patients.length} patient records · Sex filter: ${sexFilter}${
      searchQuery ? ` · Search: "${searchQuery}"` : ""
    })`,
    portalLabel,
  });

  drawSectionTitle(ctx, `Patient Records (${patients.length})`);
  drawTable(
    ctx,
    [["MRN", "Full Name", "Age / DOB", "Sex", "Blood Group", "Phone", "Status", "Registered"]],
    patients.map((p) => [
      p.mrn,
      p.full_name,
      computeAgeLabel(p.date_of_birth),
      p.sex,
      p.blood_group ?? "Pending",
      p.phone,
      p.status.toUpperCase(),
      formatPdfDate(p.created_at),
    ])
  );

  return finalizeAndSavePdf(ctx, "caresense-patient-directory");
}

/**
 * 6b. Individual Patient Front-Desk Registration & Operational Record PDF (Receptionist)
 */
export async function exportPatientFrontDeskRecordPdf(params: {
  patient: PatientRecord;
  appointments: AppointmentRecord[];
  admissions: AdmissionRecord[];
  invoices: InvoiceRecord[];
  doctors: DoctorRecord[];
}): Promise<ExportResult> {
  const { patient, appointments, admissions, invoices, doctors } = params;
  const doctorById = new Map(doctors.map((d) => [d.id, d]));

  const ctx = await createPdfReport({
    category: "PAT",
    title: "Patient Registration, Visits & Billing Record",
    subtitle: `Front-Desk Patient Dossier for ${patient.full_name} (${patient.mrn})`,
    portalLabel: "Receptionist & Front Desk",
  });

  drawPatientIdentityBlock(ctx, patient, []);

  drawSectionTitle(ctx, `Appointments (${appointments.length})`);
  if (appointments.length === 0) {
    drawCalloutBox(ctx, "Appointments", ["No appointments recorded for this patient."]);
  } else {
    drawTable(
      ctx,
      [["Scheduled Start", "Doctor", "Visit Reason", "Status"]],
      appointments.map((a) => {
        const doc = doctorById.get(a.doctor_id);
        return [
          formatPdfDateTime(a.scheduled_start),
          doc ? `${doc.full_name} (${doc.department_name})` : a.doctor_id,
          a.reason,
          a.status.toUpperCase(),
        ];
      })
    );
  }

  drawSectionTitle(ctx, `Admissions (${admissions.length})`);
  if (admissions.length === 0) {
    drawCalloutBox(ctx, "Admissions", ["No inpatient admissions recorded."]);
  } else {
    drawTable(
      ctx,
      [["Admitted", "Discharged", "Status", "Reason & Summary"]],
      admissions.map((adm) => [
        formatPdfDateTime(adm.admitted_at),
        adm.discharged_at ? formatPdfDateTime(adm.discharged_at) : "Active",
        adm.status.toUpperCase(),
        `${adm.admission_reason}${adm.discharge_summary ? ` | ${adm.discharge_summary}` : ""}`,
      ])
    );
  }

  drawSectionTitle(ctx, `Billing & Invoices (${invoices.length})`);
  if (invoices.length === 0) {
    drawCalloutBox(ctx, "Invoices", ["No billing invoices recorded."]);
  } else {
    drawTable(
      ctx,
      [["Invoice No.", "Issued", "Total", "Paid", "Due", "Status"]],
      invoices.map((inv) => [
        inv.invoice_number,
        formatPdfDate(inv.created_at),
        `INR ${inv.total_amount}`,
        `INR ${inv.paid_amount}`,
        `INR ${subtractMoney(inv.total_amount, inv.paid_amount)}`,
        inv.status.toUpperCase(),
      ])
    );
  }

  return finalizeAndSavePdf(ctx, `caresense-patient-record-${patient.mrn}-${patient.full_name}`);
}

/**
 * 7. Appointments Schedule Report PDF
 */
export async function exportAppointmentsPdf(params: {
  appointments: AppointmentRecord[];
  patientNameById: Map<string, string>;
  doctors?: DoctorRecord[];
  portalLabel: string;
  singlePatient?: PatientRecord | null;
}): Promise<ExportResult> {
  const { appointments, patientNameById, doctors = [], portalLabel, singlePatient = null } = params;
  const doctorById = new Map(doctors.map((d) => [d.id, d]));

  const ctx = await createPdfReport({
    category: "APT",
    title: "Hospital Appointments Schedule Report",
    subtitle: singlePatient
      ? `Scheduled & Historical Appointments for ${singlePatient.full_name} (${singlePatient.mrn})`
      : `Clinic Appointment Schedule (${appointments.length} total records)`,
    portalLabel,
  });

  if (singlePatient) {
    drawPatientIdentityBlock(ctx, singlePatient, []);
  }

  drawSectionTitle(ctx, `Appointments (${appointments.length})`);
  drawTable(
    ctx,
    [["Scheduled Start", "Patient", "Doctor", "Reason", "Status"]],
    appointments.map((a) => {
      const doc = doctorById.get(a.doctor_id);
      return [
        formatPdfDateTime(a.scheduled_start),
        singlePatient
          ? `${singlePatient.full_name} (${singlePatient.mrn})`
          : patientNameById.get(a.patient_id) ?? a.patient_id,
        doc ? `${doc.full_name} (${doc.department_name})` : a.doctor_id,
        a.reason,
        a.status.toUpperCase(),
      ];
    })
  );

  const slug = singlePatient ? `caresense-appointments-${singlePatient.mrn}` : "caresense-appointments";
  return finalizeAndSavePdf(ctx, slug);
}

/**
 * 8. Waiting Queue Sheet PDF
 */
export async function exportQueueSheetPdf(params: {
  queue: QueueRecord[];
  patientNameById: Map<string, string>;
  doctors: DoctorRecord[];
}): Promise<ExportResult> {
  const { queue, patientNameById, doctors } = params;
  const doctorById = new Map(doctors.map((d) => [d.id, d]));

  const ctx = await createPdfReport({
    category: "QUE",
    title: "Live Outpatient Waiting Queue Sheet",
    subtitle: `Today's Clinic Token Sequence (${queue.length} active queue entries)`,
    portalLabel: "Receptionist & Front Desk",
  });

  drawSectionTitle(ctx, `Clinic Queue Tokens (${queue.length})`);
  drawTable(
    ctx,
    [["Token #", "Queue Date", "Patient", "Consulting Doctor", "Status"]],
    queue.map((q) => {
      const doc = doctorById.get(q.doctor_id);
      return [
        `#${q.token_number}`,
        formatPdfDate(q.queue_date),
        patientNameById.get(q.patient_id) ?? q.patient_id,
        doc ? `${doc.full_name} (${doc.registration_no})` : q.doctor_id,
        q.status.toUpperCase(),
      ];
    })
  );

  return finalizeAndSavePdf(ctx, "caresense-waiting-queue");
}

/**
 * 9. Wards & Bed Capacity Report PDF
 */
export async function exportWardBedReportPdf(params: {
  wards: WardRecord[];
  portalLabel: string;
}): Promise<ExportResult> {
  const { wards, portalLabel } = params;
  const totalBeds = wards.reduce((sum, w) => sum + w.beds.length, 0);
  const occupiedBeds = wards.reduce(
    (sum, w) => sum + w.beds.filter((b) => b.status !== "available").length,
    0
  );

  const ctx = await createPdfReport({
    category: "BED",
    title: "Hospital Ward & Bed Capacity Report",
    subtitle: `Real-Time Bed Allocation & Occupancy Snapshot (${occupiedBeds} / ${totalBeds} occupied)`,
    portalLabel,
  });

  drawSectionTitle(ctx, "Capacity Summary");
  drawKeyValueGrid(ctx, [
    { label: "Total Wards", value: String(wards.length) },
    { label: "Total Beds", value: String(totalBeds) },
    { label: "Occupied / Unavailable", value: String(occupiedBeds) },
    { label: "Available Beds", value: String(totalBeds - occupiedBeds) },
  ]);

  drawSectionTitle(ctx, "Ward & Bed Allocation Matrix");
  const rows: string[][] = [];
  for (const w of wards) {
    for (const b of w.beds) {
      rows.push([w.code, w.name, w.ward_type.toUpperCase(), b.bed_code, b.status.toUpperCase()]);
    }
  }
  drawTable(ctx, [["Ward Code", "Ward Name", "Ward Type", "Bed Code", "Status"]], rows);

  return finalizeAndSavePdf(ctx, "caresense-ward-bed-capacity");
}

/**
 * 10. Departments, Doctors & Staff Directory PDF (Admin)
 */
export async function exportDepartmentsStaffPdf(params: {
  departments: DepartmentRecord[];
  doctors: DoctorRecord[];
  users: StaffUserRecord[];
}): Promise<ExportResult> {
  const { departments, doctors, users } = params;

  const ctx = await createPdfReport({
    category: "STF",
    title: "Hospital Departments, Physicians & Staff Directory",
    subtitle: `${departments.length} Department(s) · ${doctors.length} Physician(s) · ${users.length} Staff Account(s)`,
    portalLabel: "Hospital Administration",
  });

  drawSectionTitle(ctx, `Clinical Departments (${departments.length})`);
  drawTable(
    ctx,
    [["Code", "Department Name", "Status"]],
    departments.map((d) => [d.code, d.name, d.is_active ? "ACTIVE" : "INACTIVE"])
  );

  drawSectionTitle(ctx, `Registered Physicians (${doctors.length})`);
  drawTable(
    ctx,
    [["Doctor Name", "Department", "Specialization", "Qualifications", "Medical Reg. No.", "Status"]],
    doctors.map((d) => [
      d.full_name,
      d.department_name,
      d.specialization,
      d.qualifications,
      d.registration_no,
      d.is_active ? "ACTIVE" : "INACTIVE",
    ])
  );

  drawSectionTitle(ctx, `Hospital Staff Accounts (${users.length})`);
  drawTable(
    ctx,
    [["Full Name", "Work Email", "Roles", "Locale", "Status"]],
    users.map((u) => [
      u.full_name,
      u.email,
      u.roles.join(", "),
      u.preferred_locale.toUpperCase(),
      u.is_active ? "ACTIVE" : "INACTIVE",
    ])
  );

  return finalizeAndSavePdf(ctx, "caresense-departments-staff-directory");
}

/**
 * 11. Automation, AI Model Registry & Clinical Rules Governance PDF (Admin)
 */
export async function exportAutomationGovernancePdf(params: {
  models: ModelRegistryItem[];
  rules: ClinicalRuleItem[];
  jobs: { id: string; job_type: string; status: string; summary: string; executed_at: string }[];
}): Promise<ExportResult> {
  const { models, rules, jobs } = params;
  const ctx = await createPdfReport({
    category: "GOV",
    title: "AI Model Governance, Clinical Rules & Automation Report",
    subtitle: `${models.length} Registered AI Model(s) · ${rules.length} Clinical Rule(s) · ${jobs.length} Automation Job Log(s)`,
    portalLabel: "Hospital Administration",
  });

  drawSectionTitle(ctx, `Registered AI Models (${models.length})`);
  drawTable(
    ctx,
    [["Display Name", "Clinical Task", "Framework", "Active Versions", "Limitations"]],
    models.map((m) => [
      m.display_name,
      m.clinical_task,
      m.framework,
      m.versions.map((v) => `${v.version} (${v.status})`).join(", ") || "—",
      m.limitations,
    ])
  );

  drawSectionTitle(ctx, `Clinician-Configured Recovery Alert Rules (${rules.length})`);
  drawTable(
    ctx,
    [["Rule Name", "Metric", "Condition", "Severity", "Active"]],
    rules.map((r) => [
      r.name,
      r.metric_key,
      `${r.operator} ${r.threshold_value}`,
      r.severity.toUpperCase(),
      r.is_active === false ? "No" : "Yes",
    ])
  );

  drawSectionTitle(ctx, `Automation Job Execution Log (${jobs.length})`);
  drawTable(
    ctx,
    [["Executed At", "Job Type", "Status", "Summary"]],
    jobs.map((j) => [formatPdfDateTime(j.executed_at), j.job_type, j.status.toUpperCase(), j.summary])
  );

  return finalizeAndSavePdf(ctx, "caresense-ai-governance-automation");
}

/**
 * 12. Governance Audit Trail PDF (Admin)
 */
export async function exportAuditLogPdf(params: {
  entries: AuditLogEntry[];
  filterQuery: string;
}): Promise<ExportResult> {
  const { entries, filterQuery } = params;
  const ctx = await createPdfReport({
    category: "AUD",
    title: "Hospital Governance & Compliance Audit Log Report",
    subtitle: `Append-Only Security & Clinical Event Trail (${entries.length} entries${
      filterQuery ? ` · Filter: "${filterQuery}"` : ""
    })`,
    portalLabel: "Hospital Administration",
  });

  drawSectionTitle(ctx, `Audit Trail Entries (${entries.length})`);
  drawTable(
    ctx,
    [["Timestamp", "Action", "Actor Role", "Resource Type", "Resource ID", "Trace ID"]],
    entries.map((e) => [
      formatPdfDateTime(e.created_at),
      e.action,
      e.actor_role,
      e.resource_type,
      e.resource_id ?? "—",
      e.trace_id,
    ])
  );

  return finalizeAndSavePdf(ctx, "caresense-governance-audit-log");
}

/**
 * 13. Executive Hospital Analytics & Operations Report PDF (Admin Overview)
 */
export async function exportAnalyticsExecutivePdf(params: {
  analytics: AnalyticsOverviewResponse;
}): Promise<ExportResult> {
  const { analytics } = params;
  const { counts, appointment_breakdown, billing_totals } = analytics;

  const ctx = await createPdfReport({
    category: "OPS",
    title: "Executive Hospital Analytics & Clinical Operations Report",
    subtitle: "Hospital-Wide Capacity, Financials, Demographics, Imaging & Post-Op Recovery Summary",
    portalLabel: "Hospital Administration",
  });

  drawSectionTitle(ctx, "Key Hospital Indicators");
  drawKeyValueGrid(ctx, [
    { label: "Registered Patients", value: String(counts.patients) },
    { label: "Active Doctors", value: String(counts.doctors) },
    { label: "Departments", value: String(counts.departments) },
    { label: "Bed Occupancy", value: `${counts.occupied_beds} / ${counts.total_beds}` },
    { label: "Active Admissions", value: String(counts.active_admissions) },
    { label: "Active Recovery Programmes", value: String(counts.active_recovery_programmes) },
    { label: "Open Clinical Alerts", value: String(counts.open_clinical_alerts) },
    { label: "Appointments (Sched / Done / Canc)", value: `${appointment_breakdown.scheduled} / ${appointment_breakdown.completed ?? 0} / ${appointment_breakdown.cancelled}` },
    { label: "Total Billed (INR)", value: `INR ${billing_totals.billed}` },
    { label: "Total Collected (INR)", value: `INR ${billing_totals.collected}` },
  ]);

  if (analytics.department_breakdown?.length) {
    drawSectionTitle(ctx, "Departmental Workload");
    drawTable(
      ctx,
      [["Code", "Department", "Doctors", "Appointments", "Admissions"]],
      analytics.department_breakdown.map((d) => [d.code, d.department, d.doctors, d.appointments, d.admissions])
    );
  }

  if (analytics.disease_distribution?.length) {
    drawSectionTitle(ctx, "Top Coded Diagnoses (ICD-10)");
    drawTable(
      ctx,
      [["ICD-10 Code", "Description", "Cases"]],
      analytics.disease_distribution.map((d) => [d.code, d.description, d.count])
    );
  }

  if (analytics.imaging_analytics || analytics.recovery_analytics) {
    drawSectionTitle(ctx, "Imaging AI & Post-Op Recovery Metrics");
    const pairs: { label: string; value: string }[] = [];
    if (analytics.imaging_analytics) {
      pairs.push(
        { label: "Total Imaging Studies", value: String(analytics.imaging_analytics.total_studies) },
        { label: "Clinician Reviewed Studies", value: String(analytics.imaging_analytics.reviewed_count) },
        { label: "Released to Patient Portal", value: String(analytics.imaging_analytics.released_count) }
      );
    }
    if (analytics.recovery_analytics) {
      pairs.push(
        { label: "Total Recovery Check-Ins", value: String(analytics.recovery_analytics.total_checkins) },
        {
          label: "Medication Adherence",
          value:
            analytics.recovery_analytics.medication_adherence_percent !== null
              ? `${analytics.recovery_analytics.medication_adherence_percent.toFixed(1)}%`
              : "—",
        },
        {
          label: "Average Pain Score",
          value:
            analytics.recovery_analytics.avg_pain_score !== null
              ? `${analytics.recovery_analytics.avg_pain_score.toFixed(1)} / 10`
              : "—",
        }
      );
    }
    drawKeyValueGrid(ctx, pairs);
  }

  return finalizeAndSavePdf(ctx, "caresense-executive-analytics-report");
}
