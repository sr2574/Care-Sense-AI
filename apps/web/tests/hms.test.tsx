import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";

import enMessages from "../messages/en.json";
import { DataTable, type DataTableColumnDef } from "@/components/shared/data-table";
import { PatientWorkspace } from "@/features/hms/patient-workspace";
import { MriLabPanel } from "@/features/platform/mri-lab-panel";

vi.mock("@/i18n/navigation", () => ({
  Link: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...props}>
      {children}
    </a>
  ),
  usePathname: () => "/patient",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/features/hms/api", () => ({
  hmsApi: {
    getMyPatientProfile: vi.fn().mockResolvedValue({
      id: "pt-1",
      mrn: "MRN-2026-00001",
      full_name: "Subhajit Das (Demo Patient)",
      date_of_birth: "1972-04-15",
      sex: "male",
      blood_group: "O+",
      phone: "+91-9830000001",
      status: "active",
      created_at: "2026-12-12T00:00:00Z",
    }),
    getPatientEmr: vi.fn().mockResolvedValue({
      patient: {
        id: "pt-1",
        mrn: "MRN-2026-00001",
        full_name: "Subhajit Das (Demo Patient)",
        date_of_birth: "1972-04-15",
        sex: "male",
        blood_group: "O+",
        phone: "+91-9830000001",
        status: "active",
        created_at: "2026-12-12T00:00:00Z",
      },
      allergies: [],
      encounters: [],
      diagnoses: [],
      prescriptions: [
        {
          id: "rx-1",
          status: "approved",
          issued_at: "2026-12-12T00:00:00Z",
          items: [
            {
              id: "it-1",
              medication_name: "Paracetamol",
              dosage: "500mg",
              frequency: "Twice daily",
              duration_days: 5,
              instructions: null,
            },
          ],
        },
      ],
      admissions: [],
    }),
    listAppointments: vi.fn().mockResolvedValue([]),
    listInvoices: vi.fn().mockResolvedValue([
      {
        id: "inv-1",
        invoice_number: "INV-2026-0001",
        patient_id: "pt-1",
        status: "issued",
        subtotal: "1200.00",
        tax_amount: "0.00",
        total_amount: "1200.00",
        paid_amount: "0.00",
        created_at: "2026-12-12T00:00:00Z",
      },
    ]),
    cancelAppointment: vi.fn(),
  },
}));

vi.mock("@/features/platform/api", () => ({
  platformApi: {
    listModels: vi.fn().mockResolvedValue([
      {
        id: "m-1",
        slug: "brain-tumour-mri-classifier",
        display_name: "Brain Tumour MRI Classifier Adapter",
        clinical_task: "2D Brain MRI classification",
        framework: "Pluggable",
        provenance: "User supplied",
        limitations: "Awaiting verified weights.",
        versions: [
          {
            id: "mv-1",
            version: "0.1.0-unconfigured",
            artifact_format: "onnx",
            input_width: 224,
            input_height: 224,
            sha256_checksum: null,
            supports_gradcam: false,
            status: "blocked_missing_artifact",
          },
        ],
      },
    ]),
    listStudies: vi.fn().mockResolvedValue([]),
    listReleasedImaging: vi.fn().mockResolvedValue([]),
    listProgrammes: vi.fn().mockResolvedValue([]),
    getCarePlans: vi.fn().mockResolvedValue([]),
    getTimeline: vi.fn().mockResolvedValue({ checkins: [], alerts: [] }),
  },
}));

describe("Phase 2-9 HMS & Clinical AI UI Components", () => {
  it("renders accessible DataTable and passes axe", async () => {
    interface Row {
      mrn: string;
      name: string;
    }
    const cols: DataTableColumnDef<Row>[] = [
      { accessorKey: "mrn", header: "MRN" },
      { accessorKey: "name", header: "Name" },
    ];
    const { container } = render(
      <DataTable
        columns={cols}
        data={[{ mrn: "MRN-2026-00001", name: "Subhajit Das" }]}
        caption="Patients table"
      />
    );
    expect(screen.getByText("MRN-2026-00001")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders PatientWorkspace with prescriptions, recovery panel, assistant, and passes axe", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <PatientWorkspace />
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    expect(await screen.findByText(/Subhajit Das/i)).toBeInTheDocument();
    expect(await screen.findByText("Paracetamol")).toBeInTheDocument();
    expect(await screen.findByText("INV-2026-0001")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders MriLabPanel with mandatory preliminary disclaimer and passes axe", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={qc}>
        <MriLabPanel patientId="pt-1" />
      </QueryClientProvider>
    );
    expect(
      await screen.findByText(/Preliminary AI-assisted findings\. Not a medical diagnosis/i)
    ).toBeInTheDocument();
    expect(
      (await screen.findAllByText(/Brain Tumour MRI Classifier Adapter/i)).length
    ).toBeGreaterThan(0);
    expect(await axe(container)).toHaveNoViolations();
  });
});
