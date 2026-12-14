import React from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { describe, expect, it, vi } from "vitest";
import { axe } from "vitest-axe";

import enMessages from "../messages/en.json";
import hiMessages from "../messages/hi.json";
import { ChartContainer } from "@/components/charts/chart-container";
import { PatientBanner } from "@/components/clinical/patient-banner";
import { AnalyticsSuite } from "@/components/dashboard/analytics-suite";
import { InteractiveHero } from "@/components/landing/interactive-hero";
import { PortalBento } from "@/components/landing/portal-bento";
import { ReferenceLanding } from "@/components/landing/reference-landing";
import { ThemeStudio } from "@/components/landing/theme-studio";
import { BrainViewer3D } from "@/components/medical/brain-viewer-3d";
import { AnimatedCounter } from "@/components/motion/gsap-primitives";
import { AppProviders } from "@/components/providers";
import { ToastProvider } from "@/components/ui/toast";
import { CareContinuumSection } from "@/components/webgl/care-continuum-section";
import { PatientRecoveryPanel } from "@/features/platform/patient-recovery-panel";
import { subtractMoney } from "@/lib/currency";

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
  usePathname: () => "/",
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
}));

vi.mock("@/features/platform/api", () => ({
  platformApi: {
    listProgrammes: vi.fn().mockResolvedValue([
      {
        id: "prog-1",
        patient_id: "pt-1",
        protocol_name: "Post-Craniotomy Standard Protocol",
        monitoring_instructions: "Submit pain and wound checks daily.",
        status: "active",
      },
    ]),
    getCarePlans: vi.fn().mockResolvedValue([]),
    getTimeline: vi.fn().mockResolvedValue({ checkins: [], alerts: [] }),
    submitCheckIn: vi.fn(),
    toggleCareTask: vi.fn(),
  },
}));

if (typeof window !== "undefined" && !window.ResizeObserver) {
  window.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

if (typeof window !== "undefined" && !window.matchMedia) {
  window.matchMedia = vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  }));
}

describe("UI/UX Enhancement Architecture & Accessibility", () => {
  it("computes exact integer-paise monetary differences without float drift", () => {
    expect(subtractMoney("1200.00", "450.50")).toBe("749.50");
    expect(subtractMoney("19.99", "0.09")).toBe("19.90");
    expect(subtractMoney("100.00", "150.00")).toBe("0.00");
  });

  it("renders PatientBanner with allergies accessibly and passes axe", async () => {
    const { container } = render(
      <PatientBanner
        patient={{
          id: "pt-1",
          mrn: "MRN-2026-00001",
          full_name: "Subhajit Das",
          gender: "male",
          date_of_birth: "1972-04-15",
          blood_group: "O+",
          phone: "+91-9830000001",
          status: "active",
        }}
        allergies={[
          {
            id: "alg-1",
            allergen: "Penicillin",
            severity: "severe",
            reaction: "Anaphylaxis",
          },
        ]}
      />
    );
    expect(screen.getByText("MRN-2026-00001")).toBeInTheDocument();
    expect(screen.getByText("Penicillin")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("toggles ChartContainer between visual chart and accessible data table", async () => {
    const { container } = render(
      <ChartContainer
        title="Recovery Score Trend"
        ariaLabel="Recovery score trend chart"
        tableColumns={[
          { key: "date", label: "Date" },
          { key: "pain", label: "Pain" },
        ]}
        tableRows={[{ date: "2026-12-12", pain: 3 }]}
      >
        <div>Chart canvas placeholder</div>
      </ChartContainer>
    );

    expect(screen.getByRole("img", { name: "Recovery score trend chart" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /view data table/i }));
    expect(screen.getByRole("table")).toBeInTheDocument();
    expect(screen.getByText("2026-12-12")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders CareContinuumSection 2D SVG fallback cleanly and updates active stage", async () => {
    const { container } = render(<CareContinuumSection />);
    expect(
      screen.getByRole("img", { name: /Care Continuum diagram/i })
    ).toBeInTheDocument();

    const aiTab = screen.getByRole("tab", { name: /Medical AI Lab/i });
    fireEvent.click(aiTab);
    expect(aiTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/Preliminary findings only; blocked honestly/i)
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("enforces explicit pain selection without false-normal default in PatientRecoveryPanel", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container, rerender } = render(
      <QueryClientProvider client={qc}>
        <NextIntlClientProvider locale="en" messages={enMessages}>
          <ToastProvider>
            <PatientRecoveryPanel patientId="pt-1" />
          </ToastProvider>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );

    expect(
      await screen.findByText(/Post-Craniotomy Standard Protocol/i)
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Submit Today's Check-In/i }));
    expect(
      await screen.findByText(/Please tap a pain score from 0 to 10/i)
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();

    rerender(
      <QueryClientProvider client={qc}>
        <NextIntlClientProvider locale="hi" messages={hiMessages}>
          <ToastProvider>
            <PatientRecoveryPanel patientId="pt-1" />
          </ToastProvider>
        </NextIntlClientProvider>
      </QueryClientProvider>
    );
    expect(await screen.findByText(/दैनिक रिकवरी जांच/i)).toBeInTheDocument();
  });

  it("renders 21st.dev ThemeStudio, InteractiveHero, and PortalBento accessibly and updates data-palette", async () => {
    const { container } = render(
      <AppProviders>
        <div>
          <InteractiveHero
            eyebrow="Continuous Care Architecture"
            title="Clinical Ops & Recovery"
            description="Unified clinical platform."
            doctorCta="Open Doctor Portal"
            patientCta="Open Patient Portal"
          />
          <ThemeStudio />
          <PortalBento
            roleLabels={{
              doctor: "Doctor",
              patient: "Patient",
              receptionist: "Receptionist",
              admin: "Hospital Administrator",
            }}
          />
        </div>
      </AppProviders>
    );

    const sageRadio = screen.getByRole("radio", { name: /Sage Garden/i });
    fireEvent.click(sageRadio);
    expect(document.documentElement.getAttribute("data-palette")).toBe("sage-garden");

    const mriTab = screen.getByRole("tab", { name: /Brain MRI Lab/i });
    fireEvent.click(mriTab);
    expect(screen.getByText(/Medical Imaging Vault & Gate/i)).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders BrainViewer3D fallback atlas, switches anatomical regions, and passes axe", async () => {
    const { container } = render(<BrainViewer3D />);
    expect(
      screen.getByRole("img", { name: /Anatomical sagittal brain atlas/i })
    ).toBeInTheDocument();
    const limbicTab = screen.getByRole("tab", { name: /Hippocampus & Limbic/i });
    fireEvent.click(limbicTab);
    expect(limbicTab).toHaveAttribute("aria-selected", "true");
    expect(
      screen.getByText(/Deep limbic structures governing memory consolidation/i)
    ).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders AnalyticsSuite with real DB schema data and AnimatedCounter accessibly", async () => {
    const { container } = render(
      <div>
        <AnimatedCounter value={14} suffix=" patients" />
        <AnalyticsSuite
          analytics={{
            counts: {
              patients: 4,
              doctors: 1,
              departments: 3,
              active_admissions: 0,
              discharged_admissions: 0,
              total_beds: 5,
              occupied_beds: 0,
              open_clinical_alerts: 1,
              active_recovery_programmes: 1,
            },
            appointment_breakdown: { scheduled: 4, completed: 0, cancelled: 0 },
            billing_totals: { billed: "1200.00", collected: "0.00" },
            demographics: {
              sex_breakdown: [
                { sex: "female", count: 2 },
                { sex: "male", count: 2 },
              ],
              age_groups: [
                { group: "0-17", count: 0 },
                { group: "18-35", count: 1 },
                { group: "36-55", count: 2 },
                { group: "56+", count: 1 },
              ],
            },
            department_breakdown: [
              {
                code: "NEURO",
                department: "Neurosurgery & Neurology",
                doctors: 1,
                appointments: 4,
                admissions: 0,
              },
            ],
            disease_distribution: [
              {
                code: "D32.0",
                description: "Benign neoplasm of cerebral meninges",
                count: 1,
              },
            ],
            monthly_registrations: [{ month: "2026-12", count: 4 }],
            imaging_analytics: {
              total_studies: 0,
              jobs_by_status: [],
              classification_distribution: [],
              reviewed_count: 0,
              released_count: 0,
            },
            recovery_analytics: {
              total_checkins: 2,
              medication_adherence_percent: 100.0,
              avg_pain_score: 4.0,
              wound_status_breakdown: [{ status: "clean_dry", count: 2 }],
              care_task_completion_percent: 50.0,
            },
          }}
        />
      </div>
    );

    expect(screen.getAllByText("14 patients").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("D32.0")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });

  it("renders redesigned ReferenceLanding with 3D brain hero callouts, FAQ accordion, and passes axe", async () => {
    const { container } = render(
      <ReferenceLanding
        brandName="CARE-SENSE AI"
        researchNotice="Research & demonstration platform — not a clinically validated medical device."
        roleLabels={{
          admin: "Hospital Administrator",
          doctor: "Doctor",
          receptionist: "Receptionist",
          patient: "Patient",
        }}
      />
    );

    expect(
      screen.getByRole("heading", {
        name: /AI for Understanding Clinical & Brain Recovery/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.getByLabelText("Interactive 3D Allen Human Brain Atlas")
    ).toBeInTheDocument();
    const cerebTab = screen.getByRole("tab", { name: /Cerebellum/i });
    fireEvent.click(cerebTab);
    expect(cerebTab).toHaveAttribute("aria-selected", "true");

    const faqBtn = screen.getByRole("button", {
      name: /Does the 3D brain or MRI AI Lab automatically diagnose brain tumours\?/i,
    });
    fireEvent.click(faqBtn);
    expect(faqBtn).toHaveAttribute("aria-expanded", "true");
    expect(
      screen.getByText(/mandatory clinician sign-off before patient release/i)
    ).toBeInTheDocument();

    expect(await axe(container)).toHaveNoViolations();
  });
});
