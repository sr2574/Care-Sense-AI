import { beforeEach, describe, expect, it, vi } from "vitest";

const { savedFiles, textCalls, autoTableCalls, mockSave } = vi.hoisted(() => ({
  savedFiles: [] as string[],
  textCalls: [] as string[],
  autoTableCalls: [] as Array<{ head?: unknown; body?: unknown }>,
  mockSave: vi.fn((filename: string) => {
    savedFiles.push(filename);
  }),
}));

vi.mock("jspdf", () => {
  class MockJsPDF {
    internal = {
      pageSize: {
        getWidth: () => 210,
        getHeight: () => 297,
      },
    };
    lastAutoTable?: { finalY: number };
    setFillColor = vi.fn();
    setDrawColor = vi.fn();
    setLineWidth = vi.fn();
    setTextColor = vi.fn();
    setFont = vi.fn();
    setFontSize = vi.fn();
    rect = vi.fn();
    roundedRect = vi.fn();
    line = vi.fn();
    addImage = vi.fn();
    addPage = vi.fn();
    setPage = vi.fn();
    getNumberOfPages = vi.fn(() => 1);
    getTextWidth = vi.fn(() => 20);
    splitTextToSize = vi.fn((text: string) => [String(text)]);
    text = vi.fn((txt: string | string[]) => {
      if (Array.isArray(txt)) {
        textCalls.push(...txt.map(String));
      } else {
        textCalls.push(String(txt));
      }
    });
    save = mockSave;
  }
  return { jsPDF: MockJsPDF };
});

vi.mock("jspdf-autotable", () => ({
  default: vi.fn((doc: { lastAutoTable?: { finalY: number } }, opts: { head?: unknown; body?: unknown }) => {
    autoTableCalls.push({ head: opts.head, body: opts.body });
    doc.lastAutoTable = { finalY: 120 };
  }),
}));

import { generateUniqueRegNo, pdfText } from "@/lib/pdf-report";
import {
  exportAnalyticsExecutivePdf,
  exportAuditLogPdf,
  exportCarePlanReportPdf,
  exportInvoiceReceiptPdf,
  exportMriStudyReportPdf,
  exportPatientCompleteReportPdf,
  exportPatientDirectoryPdf,
  exportRecoveryReportPdf,
} from "@/features/reports/pdf-exporters";

describe("Branded PDF Report Exporters", () => {
  beforeEach(() => {
    savedFiles.length = 0;
    textCalls.length = 0;
    autoTableCalls.length = 0;
    mockSave.mockClear();
  });

  it("generates unique Reg-No values and sanitizes currency text", () => {
    const r1 = generateUniqueRegNo("EMR");
    const r2 = generateUniqueRegNo("EMR");
    expect(r1).toMatch(/^CS-EMR-\d{8}-[A-F0-9]{6}$/);
    expect(r2).toMatch(/^CS-EMR-\d{8}-[A-F0-9]{6}$/);
    expect(r1).not.toBe(r2);
    expect(pdfText("₹1,250.00 ≤ 2000")).toBe("INR 1,250.00 <= 2000");
  });

  it("exports comprehensive EMR PDF with platform branding, patient details, and unique Reg-No", async () => {
    const res = await exportPatientCompleteReportPdf({
      portalLabel: "Doctor Clinical Workspace",
      emr: {
        patient: {
          id: "pt-1",
          mrn: "MRN-2026-00001",
          full_name: "Subhajit Das",
          date_of_birth: "1972-04-15",
          sex: "male",
          blood_group: "O+",
          phone: "+91-9830000001",
          status: "active",
          created_at: "2026-12-12T00:00:00Z",
        },
        allergies: [
          { id: "al-1", allergen: "Penicillin", severity: "severe", reaction: "Rash" },
        ],
        diagnoses: [
          { id: "dx-1", icd10_code: "D32.0", description: "Benign meningioma", is_primary: true },
        ],
        encounters: [
          {
            id: "enc-1",
            chief_complaint: "Post-op review",
            status: "completed",
            started_at: "2026-12-13T10:00:00Z",
            notes: [
              {
                id: "n-1",
                version: 1,
                subjective: "Mild headache",
                objective: "GCS 15/15",
                assessment: "Stable",
                plan: "Continue meds",
              },
            ],
          },
        ],
        prescriptions: [
          {
            id: "rx-1",
            status: "approved",
            issued_at: "2026-12-13T10:30:00Z",
            items: [
              {
                id: "it-1",
                medication_name: "Levetiracetam",
                dosage: "500mg",
                frequency: "Twice daily",
                duration_days: 14,
                instructions: "After meals",
              },
            ],
          },
        ],
        admissions: [],
      },
      doctors: [
        {
          id: "doc-1",
          user_id: "u-1",
          full_name: "Dr. Arindam Chatterjee",
          department_id: "dep-1",
          department_name: "Neurosurgery",
          registration_no: "WBMC-2019-48210",
          specialization: "Neurosurgery",
          qualifications: "MBBS, MS, MCh",
          is_active: true,
        },
      ],
    });

    expect(res.regNo).toMatch(/^CS-EMR-\d{8}-[A-F0-9]{6}$/);
    expect(res.filename).toContain(res.regNo);
    expect(savedFiles).toHaveLength(1);
    expect(textCalls).toContain("CARE-SENSE AI");
    expect(textCalls).toContain(res.regNo);
    expect(textCalls).toContain("Subhajit Das");
    expect(textCalls).toContain("MRN-2026-00001");
    expect(textCalls).toContain("WBMC-2019-48210");
    expect(autoTableCalls.length).toBeGreaterThanOrEqual(2);
  });

  it("exports MRI, Recovery, CarePlan, Invoice, Directory, Audit & Analytics PDFs with unique Reg-Nos", async () => {
    const patient = {
      id: "pt-1",
      mrn: "MRN-2026-00001",
      full_name: "Subhajit Das",
      date_of_birth: "1972-04-15",
      sex: "male",
      blood_group: "O+",
      phone: "+91-9830000001",
      status: "active",
      created_at: "2026-12-12T00:00:00Z",
    };

    const results = await Promise.all([
      exportMriStudyReportPdf({
        patient,
        study: {
          id: "st-1",
          patient_id: "pt-1",
          modality: "MRI",
          body_part: "Brain",
          clinical_indication: "Post-op follow-up",
          status: "completed",
          disclaimer: "Preliminary AI-assisted findings.",
          files: [],
          inference_jobs: [],
          created_at: "2026-12-14T00:00:00Z",
        },
      }),
      exportRecoveryReportPdf({
        patient,
        timeline: { checkins: [], alerts: [] },
        portalLabel: "Patient Care Portal",
      }),
      exportCarePlanReportPdf({
        patient,
        plans: [],
        portalLabel: "Patient Care Portal",
      }),
      exportInvoiceReceiptPdf({
        invoice: {
          id: "inv-1",
          invoice_number: "INV-2026-0001",
          patient_id: "pt-1",
          status: "paid",
          subtotal: "1000.00",
          tax_amount: "0.00",
          total_amount: "1000.00",
          paid_amount: "1000.00",
          created_at: "2026-12-14T00:00:00Z",
        },
        patientName: "Subhajit Das",
        patientMrn: "MRN-2026-00001",
        portalLabel: "Receptionist & Front Desk",
      }),
      exportPatientDirectoryPdf({
        patients: [patient],
        sexFilter: "all",
        searchQuery: "",
      }),
      exportAuditLogPdf({
        entries: [
          {
            id: "a-1",
            trace_id: "tr-1",
            actor_role: "admin",
            action: "patients.created",
            resource_type: "patient",
            resource_id: "pt-1",
            created_at: "2026-12-14T00:00:00Z",
          },
        ],
        filterQuery: "",
      }),
      exportAnalyticsExecutivePdf({
        analytics: {
          counts: {
            patients: 5,
            doctors: 2,
            departments: 3,
            active_admissions: 1,
            total_beds: 5,
            occupied_beds: 1,
            open_clinical_alerts: 0,
            active_recovery_programmes: 1,
          },
          appointment_breakdown: { scheduled: 2, cancelled: 0 },
          billing_totals: { billed: "1200.00", collected: "1000.00" },
        },
      }),
    ]);

    const regNos = results.map((r) => r.regNo);
    expect(new Set(regNos).size).toBe(results.length);
    expect(savedFiles).toHaveLength(results.length);
  });
});
