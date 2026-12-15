"use client";

import * as React from "react";
import Image from "next/image";
import {
  Activity,
  ArrowUpRight,
  Brain,
  Check,
  FileText,
  Menu,
  Mic,
  Minus,
  Plus,
  ScanSearch,
  ShieldCheck,
  Sparkles,
  Stethoscope,
  Users,
} from "lucide-react";

import { BrainViewer3D } from "@/components/medical/brain-viewer-3d";
import { GsapScrollReveal } from "@/components/motion/gsap-primitives";
import { PwaInstallButton } from "@/components/pwa-install-button";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Link, useRouter } from "@/i18n/navigation";
import { cn } from "@/lib/utils";

interface ReferenceLandingProps {
  brandName: string;
  researchNotice: string;
  roleLabels: {
    admin: string;
    doctor: string;
    receptionist: string;
    patient: string;
  };
}

const CORE_CARDS = [
  {
    id: "emr",
    eyebrow: "Hospital EMR & Queue",
    title: "UNIFIED CLINICAL OPERATIONS",
    description:
      "Patient registration, conflict-free appointments, bed control, SOAP encounters, and billing.",
    href: "/receptionist",
    variant: "neuro",
  },
  {
    id: "mri",
    eyebrow: "Medical Imaging Vault",
    title: "BRAIN TUMOUR AI LAB",
    description:
      "Private MRI storage, model-registry inference gating, and mandatory clinician sign-off.",
    href: "/doctor/mri-lab",
    variant: "chart",
  },
  {
    id: "recovery",
    eyebrow: "Hospital-to-Home Care",
    title: "POST-OP RECOVERY ENGINE",
    description:
      "Daily patient vitals check-ins, deterministic escalation rules, and EN/HI/BN guidance.",
    href: "/patient/recovery",
    variant: "brain",
  },
] as const;

const DIFFERENTIATORS = [
  {
    title: "Instant Filtering & Global Search",
    body: "Search active patients by MRN, age/sex demographics, and department via the Receptionist Registry and ⌘K Command Palette.",
    href: "/receptionist/patients",
    icon: Users,
  },
  {
    title: "Longitudinal EMR & Vitals History",
    body: "Review allergies, chronic diagnoses, SOAP notes, prescriptions, and clinician-verified MRI reports in one patient timeline.",
    href: "/doctor/patients",
    icon: FileText,
  },
  {
    title: "Deterministic Recovery Rules",
    body: "Clinician-configured pain, fever, SpO2, and missed check-in thresholds trigger structured alerts without black-box guesses.",
    href: "/doctor/recovery",
    icon: ShieldCheck,
  },
  {
    title: "Multilingual & Honest AI Safety",
    body: "Confirmation-gated English, Hindi, and Bengali assistant with instant 112/108 emergency bypass and no autonomous prescribing.",
    href: "/patient/assistant",
    icon: Mic,
  },
] as const;

const WORKFLOW_STEPS = [
  {
    step: "01",
    badge: "INTAKE",
    title: "Register patients, verify allergies, and schedule conflict-free visits.",
    description:
      "Receptionists issue unique MRNs, monitor waiting queues, allocate beds with concurrency protection, and surface allergy warnings upfront.",
    href: "/receptionist",
    cta: "Receptionist Desk",
    icon: Users,
    align: "left" as const,
  },
  {
    step: "02",
    badge: "AI LAB",
    title: "Upload brain MRI studies and require clinician sign-off before release.",
    description:
      "Private PNG/JPEG MRI studies are SHA-256 verified, matched against model registry adapters, and gated behind explicit doctor approval.",
    href: "/doctor/mri-lab",
    cta: "Open Brain MRI Lab",
    icon: Brain,
    align: "right" as const,
  },
  {
    step: "03",
    badge: "CHECK-IN",
    title: "Capture daily post-operative vitals, pain scores, and wound status.",
    description:
      "Patients log recovery measurements with an accessible elderly-friendly interface in English, Hindi, or Bengali without false defaults.",
    href: "/patient/recovery",
    cta: "Patient Recovery",
    icon: Activity,
    align: "left" as const,
  },
  {
    step: "04",
    badge: "ESCALATE",
    title: "Triage clinical alerts and coordinate continuous hospital follow-up.",
    description:
      "Doctors acknowledge or escalate triggered recovery alerts in real time while administrators monitor live hospital analytics.",
    href: "/doctor/recovery",
    cta: "Recovery Command",
    icon: Stethoscope,
    align: "right" as const,
  },
] as const;

const ECOSYSTEM_PILLARS = [
  {
    badge: "Clinical & Operations Suite",
    headline: "4 Connected Hospital Workspaces",
    subcopy: "Unified clinical governance for doctors, administrators, and front-desk coordinators.",
    features: [
      "Role-scoped dashboards for Admin, Doctor, Receptionist, and Patient",
      "Real PostgreSQL/SQLite analytics across demographics, beds & departments",
      "Private MRI object vault with mandatory preliminary disclaimer",
      "Doctor-signed prescriptions & immutable longitudinal audit logs",
    ],
    ctaLabel: "Open Doctor Workspace",
    href: "/doctor",
  },
  {
    badge: "Continuous Recovery & Access",
    headline: "Post-Op Monitoring + Voice Care",
    subcopy: "Accessible multilingual post-discharge tracking designed for Indian clinical workflows.",
    features: [
      "Explicit daily vitals reporting (temperature, SpO2, BP, pain & wound)",
      "Clinician-configured alert protocols (never hard-coded thresholds)",
      "English, Hindi (हिन्दी), and Bengali (বাংলা) UI + voice transcript editor",
      "HL7 FHIR R4 patient bundle export & 112/108 urgent care bypass",
    ],
    ctaLabel: "Open Patient Portal",
    href: "/patient",
  },
] as const;

const ROLE_HIGHLIGHTS = [
  {
    title: "Doctor Clinical Workspace",
    subtitle: "Neurosurgery · Outpatient · MRI Review",
    summary:
      "Manage consultations, write SOAP notes and prescriptions, inspect the 3D Allen Human Brain reference, and approve preliminary AI imaging reports.",
    href: "/doctor",
  },
  {
    title: "Hospital Administration",
    subtitle: "Operations · Analytics · Governance",
    summary:
      "Inspect live database charts for patient registrations, department workload, disease ICD-10 breakdown, bed occupancy, and RBAC audit trails.",
    href: "/admin",
  },
] as const;

const FAQ_ITEMS = [
  {
    q: "What is CARE-SENSE AI and how does Open Workspace Mode work?",
    a: "CARE-SENSE AI is an open-workspace hospital operations, neuro-imaging review, and post-operative recovery platform. Users can switch cleanly between Administrator, Doctor, Receptionist, and Patient portals without a blocking login gate while backend endpoints retain strict X-CareSense-Role boundaries.",
  },
  {
    q: "Does the 3D brain or MRI AI Lab automatically diagnose brain tumours?",
    a: "No. The hero and MRI Lab 3D brain viewer renders the open-science Allen Human Reference Atlas (CC BY 4.0) strictly for neuroanatomical orientation. Uploaded MRI inference remains explicitly gated unless real trained weights are configured and requires mandatory clinician sign-off before patient release.",
  },
  {
    q: "How does post-operative recovery alerting avoid false-normal readings?",
    a: "Patients must explicitly pick pain scores, temperature, SpO2, and wound condition during daily check-ins. Missing check-ins never default to normal, and escalation rules evaluate only clinician-approved patient or procedure thresholds.",
  },
  {
    q: "Which languages are supported across UI and voice assistance?",
    a: "The entire platform supports English, Hindi (हिन्दी), and Bengali (বাংলা) with localized Noto Sans typography, editable speech transcripts, confirmation-gated logging, and an always-live 112 / 108 emergency notice.",
  },
  {
    q: "Can patient data be exported for clinical interoperability?",
    a: "Yes. Authorized administrators and doctors can export longitudinal records as HL7 FHIR R4 JSON bundles and export filtered patient registries directly to CSV.",
  },
] as const;

function CentralNeuralSvg() {
  return (
    <svg
      viewBox="0 0 340 280"
      aria-hidden="true"
      className="mx-auto h-60 w-full max-w-[320px] select-none sm:h-72"
    >
      <defs>
        <radialGradient id="somaCore" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ef4444" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#dc2626" stopOpacity="0.8" />
          <stop offset="100%" stopColor="#818cf8" stopOpacity="0.15" />
        </radialGradient>
        <radialGradient id="nodeGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#6366f1" stopOpacity="0.05" />
        </radialGradient>
      </defs>

      {/* Dendrite & axon network branches */}
      <g fill="none" strokeLinecap="round">
        <path d="M170 140 C130 115, 95 92, 48 68" stroke="#93c5fd" strokeWidth="2.5" />
        <path d="M105 98 C82 108, 60 120, 32 132" stroke="#cbd5e1" strokeWidth="1.6" />
        <path d="M126 112 C116 78, 110 52, 108 26" stroke="#a5b4fc" strokeWidth="1.8" />
        <path d="M170 140 C215 110, 248 82, 294 56" stroke="#c4b5fd" strokeWidth="2.4" />
        <path d="M235 96 C252 114, 280 126, 310 130" stroke="#93c5fd" strokeWidth="1.7" />
        <path d="M222 80 C226 55, 232 38, 246 22" stroke="#cbd5e1" strokeWidth="1.5" />
        <path d="M170 140 C142 175, 110 205, 62 234" stroke="#fca5a5" strokeWidth="2.4" />
        <path d="M120 192 C92 192, 62 186, 36 178" stroke="#cbd5e1" strokeWidth="1.6" />
        <path d="M138 184 C138 214, 146 240, 152 262" stroke="#a5b4fc" strokeWidth="1.7" />
        <path d="M170 140 C212 168, 246 198, 286 228" stroke="#93c5fd" strokeWidth="2.5" />
        <path d="M225 182 C258 176, 284 176, 314 182" stroke="#c4b5fd" strokeWidth="1.6" />
        <path d="M202 166 C206 205, 208 232, 212 260" stroke="#cbd5e1" strokeWidth="1.5" />
      </g>

      {/* Synaptic hubs */}
      <circle cx="96" cy="96" r="14" fill="url(#nodeGlow)" />
      <circle cx="242" cy="90" r="16" fill="url(#nodeGlow)" />
      <circle cx="116" cy="196" r="12" fill="url(#nodeGlow)" />
      <circle cx="235" cy="186" r="15" fill="url(#nodeGlow)" />

      {/* Central soma body */}
      <circle cx="170" cy="140" r="46" fill="url(#somaCore)" opacity="0.28" />
      <circle cx="170" cy="140" r="24" fill="#ef4444" opacity="0.88" />
      <circle cx="170" cy="140" r="11" fill="#7f1d1d" />
      <circle cx="165" cy="135" r="3.5" fill="#fecaca" />

      {/* Terminal nodes */}
      {[
        [48, 68],
        [108, 26],
        [294, 56],
        [310, 130],
        [62, 234],
        [152, 262],
        [286, 228],
        [314, 182],
      ].map(([cx, cy], idx) => (
        <circle
          key={idx}
          cx={cx}
          cy={cy}
          r="4.5"
          fill={idx % 2 === 0 ? "#6366f1" : "#0ea5e9"}
        />
      ))}
    </svg>
  );
}

function FeatureCardArtwork({ variant }: { variant: "neuro" | "chart" | "brain" }) {
  if (variant === "neuro") {
    return (
      <svg viewBox="0 0 120 96" aria-hidden="true" className="mx-auto h-24 w-28">
        <defs>
          <linearGradient id="neuroGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#60a5fa" />
            <stop offset="100%" stopColor="#7c3aed" />
          </linearGradient>
        </defs>
        <rect x="24" y="48" width="72" height="32" rx="10" fill="url(#neuroGrad)" opacity="0.85" />
        <rect x="30" y="42" width="60" height="24" rx="8" fill="#a78bfa" opacity="0.9" />
        <circle cx="60" cy="30" r="18" fill="url(#neuroGrad)" />
        <path
          d="M52 28 C52 22, 68 22, 68 28 C68 35, 52 35, 52 28 Z"
          fill="#e0f2fe"
          opacity="0.85"
        />
      </svg>
    );
  }
  if (variant === "chart") {
    return (
      <svg viewBox="0 0 120 96" aria-hidden="true" className="mx-auto h-24 w-28">
        <defs>
          <linearGradient id="pieGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#8b5cf6" />
          </linearGradient>
        </defs>
        <ellipse cx="60" cy="56" rx="34" ry="22" fill="#7c3aed" opacity="0.55" />
        <ellipse cx="60" cy="48" rx="34" ry="22" fill="url(#pieGrad)" />
        <path d="M60 48 L60 26 A34 22 0 0 1 92 43 Z" fill="#f3e8ff" opacity="0.92" />
        <circle cx="60" cy="48" r="5" fill="#1e1b4b" opacity="0.25" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 120 96" aria-hidden="true" className="mx-auto h-24 w-28">
      <defs>
        <linearGradient id="headGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#67e8f9" />
          <stop offset="100%" stopColor="#8b5cf6" />
        </linearGradient>
      </defs>
      <path
        d="M58 18 C40 18, 30 31, 30 46 C30 58, 38 66, 42 74 L44 84 L74 84 L76 70 C85 64, 90 54, 88 42 C86 28, 74 18, 58 18 Z"
        fill="url(#headGrad)"
      />
      <path
        d="M46 44 L54 44 L58 34 L63 54 L68 42 L76 42"
        fill="none"
        stroke="#ffffff"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function subscribeViewportWidth(callback: () => void) {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("resize", callback);
  return () => window.removeEventListener("resize", callback);
}

function getIsDesktopViewport(): boolean {
  if (typeof window === "undefined") return true;
  return window.innerWidth >= 768;
}

export function ReferenceLanding({
  brandName,
  researchNotice,
  roleLabels,
}: ReferenceLandingProps) {
  const router = useRouter();
  const [openFaq, setOpenFaq] = React.useState<number>(0);
  const [openStep, setOpenStep] = React.useState<number>(0);
  const [quickPortal, setQuickPortal] = React.useState<string>("/doctor");
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);
  const isDesktop = React.useSyncExternalStore(
    subscribeViewportWidth,
    getIsDesktopViewport,
    () => true
  );

  return (
    <div className="min-h-screen overflow-x-clip bg-white text-[#11131a]">
      {/* HERO BANNER — Luminous Ice-Blue to Orchid-Lavender Gradient */}
      <div
        className="relative overflow-hidden"
        style={{
          background:
            "linear-gradient(135deg, #e7efff 0%, #dde6ff 36%, #f0d7ff 74%, #fae3ff 100%)",
        }}
      >
        {/* Soft atmospheric highlights (lightweight radial gradients, zero blur-3xl GPU thrashing) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 -right-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,rgba(216,180,254,0.32),transparent_70%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-0 left-1/3 h-64 w-80 rounded-full bg-[radial-gradient(circle,rgba(186,230,253,0.32),transparent_70%)]"
        />

        {/* Navbar integrated over hero gradient */}
        <header className="relative z-20 mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <Link
            href="/"
            className="flex items-center gap-2.5 text-base font-bold tracking-tight text-[#11131a]"
          >
            <Image
              src="/brand/caresense-mark.png"
              alt="CARE-SENSE AI logo"
              width={36}
              height={36}
              unoptimized
              className="size-9 rounded-lg object-cover shadow-xs"
            />
            <span>{brandName}</span>
          </Link>

          <nav
            aria-label="Landing page sections"
            className="hidden items-center gap-6 text-xs font-medium text-[#374151] md:flex"
          >
            <a href="#overview" className="transition-colors hover:text-[#11131a]">
              Overview
            </a>
            <a href="#features" className="transition-colors hover:text-[#11131a]">
              Features
            </a>
            <a href="#workflow" className="transition-colors hover:text-[#11131a]">
              How It Works
            </a>
            <a href="#portals" className="transition-colors hover:text-[#11131a]">
              Portals
            </a>
            <a href="#faq" className="transition-colors hover:text-[#11131a]">
              FAQ
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <PwaInstallButton variant="navbar" />
            <Link
              href="/doctor"
              className="hidden h-9 items-center rounded-full bg-[#12131a] px-4 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#232533] sm:inline-flex"
            >
              Open Workspace
            </Link>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex size-9 items-center justify-center rounded-full border border-[#12131a]/15 bg-white/80 text-[#11131a] transition-colors hover:bg-white md:hidden"
            >
              <Menu className="size-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
          <SheetContent
            side="right"
            title={brandName}
            description="Navigate sections or switch clinical domain"
            closeLabel="Close"
          >
            <div className="space-y-6">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Sections
                </p>
                <nav aria-label="Mobile landing navigation" className="flex flex-col gap-1">
                  {[
                    { href: "#overview", label: "Overview" },
                    { href: "#features", label: "Features" },
                    { href: "#workflow", label: "How It Works" },
                    { href: "#portals", label: "Portals" },
                    { href: "#faq", label: "FAQ" },
                  ].map((item) => (
                    <a
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-10 items-center rounded-lg px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      {item.label}
                    </a>
                  ))}
                </nav>
              </div>

              <div className="space-y-2 border-t pt-4">
                <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Choose Domain / Portal
                </p>
                <div className="grid gap-1.5">
                  {[
                    { href: "/doctor", label: roleLabels.doctor },
                    { href: "/doctor/mri-lab", label: "Brain Tumour MRI Lab" },
                    { href: "/patient", label: roleLabels.patient },
                    { href: "/receptionist", label: roleLabels.receptionist },
                    { href: "/admin", label: roleLabels.admin },
                  ].map((portal) => (
                    <Link
                      key={portal.href}
                      href={portal.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className="flex min-h-10 items-center justify-between rounded-lg border bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-muted"
                    >
                      <span>{portal.label}</span>
                      <ArrowUpRight className="size-4 text-muted-foreground" aria-hidden="true" />
                    </Link>
                  ))}
                </div>
              </div>

              <div className="border-t pt-4">
                <PwaInstallButton variant="footer" className="w-full justify-center" />
              </div>
            </div>
          </SheetContent>
        </Sheet>

        {/* Hero Split Grid */}
        <section
          aria-labelledby="hero-heading"
          className="relative z-10 mx-auto grid max-w-6xl items-center gap-6 px-4 pt-2 pb-8 sm:px-6 lg:grid-cols-12 lg:gap-8 lg:py-8"
        >
          <div className="min-w-0 space-y-4 sm:space-y-5 lg:col-span-5">
            <span className="inline-flex items-center gap-2 rounded-full border border-white/75 bg-white/80 px-3 py-1 text-[11px] font-semibold text-[#4c1d95]">
              <Sparkles className="size-3.5 text-[#7c3aed]" aria-hidden="true" />
              <span>Hospital OS · Medical AI · Post-Op Recovery</span>
            </span>

            <h1
              id="hero-heading"
              className="text-3xl leading-tight font-semibold tracking-tight text-[#11131a] sm:text-4xl lg:text-5xl lg:leading-[1.08]"
            >
              AI for Understanding Clinical &amp; Brain Recovery
            </h1>

            <p className="max-w-lg text-sm leading-relaxed text-[#434a5d] sm:text-base">
              CARE-SENSE AI connects hospital administration, private brain MRI review, and continuous post-operative recovery monitoring into one multilingual healthcare operating platform.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link
                href="/doctor"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#12131a] px-6 text-sm font-semibold text-white shadow-sm transition-transform hover:-translate-y-0.5 hover:bg-[#222533] sm:w-auto"
              >
                <span>Open Clinical Workspace</span>
              </Link>
              <Link
                href="/doctor/mri-lab"
                className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[#12131a]/30 bg-white/75 px-6 text-sm font-semibold text-[#11131a] transition-colors hover:bg-white sm:w-auto"
              >
                <ScanSearch className="size-4" aria-hidden="true" />
                <span>Launch MRI AI Lab</span>
              </Link>
            </div>

            <p className="hidden text-[11px] text-[#525a70] md:block">
              Interactive 3D visualization uses the{" "}
              <span className="font-semibold text-[#11131a]">
                Allen Human Reference Atlas (CC BY 4.0 · 283 structures)
              </span>{" "}
              for neuroanatomical reference.
            </p>
          </div>

          {/* Existing 3D Brain Model rendered only on tablet/desktop (>= 768px) for fast mobile UX */}
          {isDesktop && (
            <div className="relative hidden min-w-0 md:block lg:col-span-7">
              <BrainViewer3D variant="hero" />

              <div className="mt-3 flex items-center justify-end gap-3 text-xs text-[#3b4259]">
                <div className="flex -space-x-2" aria-hidden="true">
                  {["DR", "AD", "RX", "PT"].map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex size-7 items-center justify-center rounded-full border-2 border-white bg-[#1e1b4b] text-[10px] font-bold text-white shadow-xs"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
                <span>
                  <strong className="font-semibold text-[#11131a]">4 Role Portals</strong> · Unified Clinical OS
                </span>
              </div>
            </div>
          )}
        </section>
      </div>

      <main>
        {/* SECTION 2 — What Is CARE-SENSE AI? (Centered Copy + 2x2 Neural Hub Diagram) */}
        <section id="overview" className="mx-auto max-w-5xl px-6 py-16 sm:py-20">
          <GsapScrollReveal className="space-y-12">
            <div className="gsap-reveal-item mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                What Is CARE-SENSE AI?
              </p>
              <h2 className="mt-2 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Unified Clinical &amp; Recovery Intelligence
              </h2>
              <p className="mt-3 text-sm leading-relaxed text-[#525a70]">
                CARE-SENSE AI bridges disconnected inpatient records, radiology AI decision-support, and post-discharge patient monitoring so clinical teams act early on verified recovery signals.
              </p>
            </div>

            <div className="gsap-reveal-item grid items-center gap-8 lg:grid-cols-12">
              <div className="space-y-10 text-left lg:col-span-4 lg:text-right">
                <div>
                  <h3 className="text-sm font-semibold text-[#11131a]">
                    • Hospital EMR &amp; Bed Control
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525a70]">
                    Conflict-free scheduling, concurrency-safe bed allocation, SOAP consultation notes, and Decimal-exact billing.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#11131a]">
                    • Private Brain MRI Gate
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525a70]">
                    SHA-256 verified imaging uploads with honest unconfigured-model state checks and mandatory clinician sign-off.
                  </p>
                </div>
              </div>

              <div className="hidden lg:col-span-4 lg:block">
                <CentralNeuralSvg />
              </div>

              <div className="space-y-10 text-left lg:col-span-4">
                <div>
                  <h3 className="text-sm font-semibold text-[#11131a]">
                    • Rules-Driven Recovery Monitor
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525a70]">
                    Tracks patient-submitted temperature, BP, SpO2, pain, and wound heal status without synthetic normal assumptions.
                  </p>
                </div>
                <div>
                  <h3 className="text-sm font-semibold text-[#11131a]">
                    • Multilingual Patient Access
                  </h3>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#525a70]">
                    Elderly-friendly care plans and confirmation-gated voice/text support in English, Hindi, and Bengali.
                  </p>
                </div>
              </div>
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 3 — Core Features: 3 Lavender-Gradient Pillar Cards */}
        <section id="features" className="mx-auto max-w-6xl px-6 py-10 sm:py-14">
          <GsapScrollReveal className="space-y-8">
            <div className="gsap-reveal-item mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                Core Features:
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Precision Workflows Across Every Portal
              </h2>
              <p className="mt-3 text-xs leading-relaxed text-[#525a70] sm:text-sm">
                Role-scoped modules engineered for clinical reliability, backend RBAC isolation, and zero fabricated telemetry.
              </p>
            </div>

            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
              {CORE_CARDS.map((card) => (
                <Link
                  key={card.id}
                  href={card.href}
                  className="gsap-reveal-item group flex w-[84%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-[#e3d7ff]/80 p-6 text-center shadow-xs transition-all hover:-translate-y-1 hover:border-[#c084fc] hover:shadow-md md:w-auto md:p-7"
                  style={{
                    background:
                      "linear-gradient(180deg, #f3f5fc 0%, #f5edff 55%, #fae0ff 100%)",
                  }}
                >
                  <div className="py-4">
                    <FeatureCardArtwork variant={card.variant} />
                  </div>
                  <div className="space-y-2 pt-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#6d28d9]">
                      {card.eyebrow}
                    </p>
                    <h3 className="text-sm font-bold tracking-wide text-[#11131a]">
                      {card.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#525a70]">
                      {card.description}
                    </p>
                  </div>
                </Link>
              ))}
            </div>

            <div className="gsap-reveal-item text-center">
              <Link
                href="/doctor"
                className="inline-flex h-10 items-center rounded-full bg-[#12131a] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#232533]"
              >
                Explore All Workspaces
              </Link>
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 4 — What Makes Us Different? (2x2 White Icon Grid) */}
        <section className="mx-auto max-w-5xl px-6 py-16">
          <GsapScrollReveal className="space-y-8">
            <div className="gsap-reveal-item mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                What Makes Us Different?
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Unlocking Connected Clinical Insight:
              </h2>
              <p className="mt-2.5 text-xs text-[#525a70] sm:text-sm">
                Designed around clinician sign-off gates, live database analytics, and accessible multilingual care.
              </p>
            </div>

            <div className="-mx-4 flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-2 md:gap-4 md:overflow-visible md:px-0 md:pb-0">
              {DIFFERENTIATORS.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.title}
                    href={item.href}
                    className="gsap-reveal-item group w-[84%] shrink-0 snap-center rounded-2xl border border-slate-200/90 bg-white p-5 transition-all hover:border-purple-300 hover:shadow-sm md:w-auto md:p-6"
                  >
                    <div className="flex items-start justify-between">
                      <span className="inline-flex size-9 items-center justify-center rounded-xl bg-[#f3e8ff] text-[#6d28d9]">
                        <Icon className="size-4" aria-hidden="true" />
                      </span>
                      <ArrowUpRight
                        className="size-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[#6d28d9]"
                        aria-hidden="true"
                      />
                    </div>
                    <h3 className="mt-4 text-sm font-semibold text-[#11131a]">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 text-xs leading-relaxed text-[#525a70]">
                      {item.body}
                    </p>
                  </Link>
                );
              })}
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 5 — How It Works? (Signature Alternating 4-Step Checkerboard) */}
        <section id="workflow" className="mx-auto max-w-4xl px-6 py-14 sm:py-16">
          <GsapScrollReveal className="space-y-10">
            <div className="gsap-reveal-item mx-auto max-w-xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                How It Works?
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Clinical Continuity in Just 4 Steps:
              </h2>
              <p className="mt-2.5 text-xs text-[#525a70] sm:text-sm">
                End-to-end orchestration from front-desk patient intake to doctor-monitored post-operative recovery.
              </p>
            </div>

            <div className="space-y-3 md:space-y-6">
              {WORKFLOW_STEPS.map((s, idx) => {
                const Icon = s.icon;
                const isStepOpen = openStep === idx;
                const stepVisual = (
                  <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-[#f8f9fd] p-5 shadow-xs md:p-6">
                    <div className="flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-[#60a5fa] to-[#7c3aed] text-white shadow-sm md:size-16">
                      <Icon className="size-6 md:size-8" aria-hidden="true" />
                    </div>
                    <div className="text-right">
                      <span
                        aria-hidden="true"
                        className="block text-2xl font-bold tracking-tight text-slate-300 md:text-3xl"
                      >
                        {s.step}
                      </span>
                      <span className="text-xs font-bold tracking-widest text-[#4c1d95]">
                        {s.badge}
                      </span>
                    </div>
                  </div>
                );

                const stepCopy = (
                  <div className="flex flex-col justify-center space-y-2 px-2">
                    <h3 className="text-base font-semibold text-[#11131a]">
                      {s.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-[#525a70]">
                      {s.description}
                    </p>
                    <div>
                      <Link
                        href={s.href}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#6d28d9] hover:underline"
                      >
                        <span>{s.cta}</span>
                        <ArrowUpRight className="size-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                );

                return (
                  <div
                    key={s.step}
                    className="gsap-reveal-item rounded-2xl border border-slate-200/80 bg-white md:rounded-none md:border-0 md:bg-transparent"
                  >
                    {/* Mobile collapsible accordion header */}
                    <button
                      type="button"
                      aria-expanded={isStepOpen}
                      onClick={() => setOpenStep(isStepOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left md:hidden"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#60a5fa] to-[#7c3aed] text-white">
                          <Icon className="size-4" aria-hidden="true" />
                        </span>
                        <div>
                          <span className="block text-[10px] font-bold tracking-widest text-[#6d28d9]">
                            STEP {s.step} · {s.badge}
                          </span>
                          <span className="text-sm font-semibold text-[#11131a]">
                            {s.title}
                          </span>
                        </div>
                      </div>
                      {isStepOpen ? (
                        <Minus className="size-4 shrink-0 text-[#6d28d9]" aria-hidden="true" />
                      ) : (
                        <Plus className="size-4 shrink-0 text-[#525a70]" aria-hidden="true" />
                      )}
                    </button>

                    {isStepOpen && (
                      <div className="border-t border-slate-100 px-4 pt-3 pb-4 md:hidden">
                        <p className="text-xs leading-relaxed text-[#525a70]">
                          {s.description}
                        </p>
                        <Link
                          href={s.href}
                          className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#6d28d9] hover:underline"
                        >
                          <span>{s.cta}</span>
                          <ArrowUpRight className="size-3.5" aria-hidden="true" />
                        </Link>
                      </div>
                    )}

                    {/* Desktop alternating checkerboard */}
                    <div className="hidden items-center gap-6 md:grid md:grid-cols-2">
                      {s.align === "left" ? (
                        <>
                          {stepVisual}
                          {stepCopy}
                        </>
                      ) : (
                        <>
                          <div className="order-2 md:order-1">{stepCopy}</div>
                          <div className="order-1 md:order-2">{stepVisual}</div>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 6 — Ecosystem Pillars (2-Column Soft Lavender Gradient Cards) */}
        <section id="portals" className="mx-auto max-w-5xl px-6 py-16">
          <GsapScrollReveal className="space-y-8">
            <div className="gsap-reveal-item mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                Platform Ecosystem
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Built for Clinical &amp; Patient Growth:
              </h2>
              <p className="mt-2.5 text-xs text-[#525a70] sm:text-sm">
                Launch any workspace directly in Open Workspace Mode—no setup wizard blocking access.
              </p>
            </div>

            <div className="grid gap-6 md:grid-cols-2">
              {ECOSYSTEM_PILLARS.map((pillar) => (
                <div
                  key={pillar.badge}
                  className="gsap-reveal-item flex flex-col justify-between rounded-2xl border border-[#e3d7ff]/80 p-8 shadow-xs"
                  style={{
                    background:
                      "linear-gradient(180deg, #f3f5fc 0%, #f7ebff 65%, #fce4ff 100%)",
                  }}
                >
                  <div>
                    <div className="border-b border-purple-200/60 pb-5 text-center">
                      <p className="text-sm font-semibold text-[#11131a]">
                        {pillar.badge}
                      </p>
                      <p className="mt-1 text-xs text-[#525a70]">{pillar.subcopy}</p>
                      <p className="mt-4 text-2xl font-bold tracking-tight text-[#11131a]">
                        {pillar.headline}
                      </p>
                    </div>

                    <ul className="mt-6 space-y-3">
                      {pillar.features.map((feat) => (
                        <li
                          key={feat}
                          className="flex items-start gap-2.5 text-xs text-[#374151]"
                        >
                          <Check
                            className="mt-0.5 size-4 shrink-0 text-[#6d28d9]"
                            aria-hidden="true"
                          />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="mt-8 text-center">
                    <Link
                      href={pillar.href}
                      className="inline-flex h-10 items-center rounded-full bg-[#12131a] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#232533]"
                    >
                      {pillar.ctaLabel}
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 7 — Clinical Workspaces Overview (3-Card Row matching Testimonial Card Style) */}
        <section className="mx-auto max-w-5xl px-6 py-14">
          <GsapScrollReveal className="space-y-8">
            <div className="gsap-reveal-item mx-auto max-w-2xl text-center">
              <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
                Role Architecture:
              </p>
              <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
                Designed for Hospital Teams &amp; Patients
              </h2>
              <p className="mt-2.5 text-xs text-[#525a70] sm:text-sm">
                Dedicated interfaces ensure receptionists, clinicians, administrators, and recovering patients only see relevant workflows.
              </p>
            </div>

            <div className="-mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-3 md:mx-0 md:grid md:grid-cols-3 md:gap-5 md:overflow-visible md:px-0 md:pb-0">
              {/* First summary gradient card */}
              <div
                className="gsap-reveal-item flex w-[84%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-[#e3d7ff]/80 p-6 md:w-auto"
                style={{
                  background:
                    "linear-gradient(150deg, #eff4ff 0%, #f4dcff 100%)",
                }}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#4c1d95] shadow-xs">
                      4 Roles Active
                    </span>
                    <span className="text-[11px] font-medium text-[#525a70]">
                      RBAC Enforced
                    </span>
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-[#374151]">
                    Backend header &amp; route scoping prevents unauthorized access to clinical notes and unreviewed AI findings across all portals.
                  </p>
                </div>
                <Link
                  href="/receptionist"
                  className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#11131a] hover:underline"
                >
                  <span>Open Receptionist Desk</span>
                  <ArrowUpRight className="size-3.5" aria-hidden="true" />
                </Link>
              </div>

              {ROLE_HIGHLIGHTS.map((card) => (
                <div
                  key={card.title}
                  className="gsap-reveal-item flex w-[84%] shrink-0 snap-center flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-xs md:w-auto"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-bold text-[#11131a]">
                          {card.title}
                        </p>
                        <p className="text-[11px] text-[#6b7280]">
                          {card.subtitle}
                        </p>
                      </div>
                      <span
                        aria-hidden="true"
                        className="text-2xl font-bold leading-none text-[#e9d5ff]"
                      >
                        &rdquo;
                      </span>
                    </div>
                    <p className="mt-4 text-xs leading-relaxed text-[#4b5563]">
                      {card.summary}
                    </p>
                  </div>
                  <Link
                    href={card.href}
                    className="mt-5 inline-flex items-center gap-1 text-xs font-semibold text-[#6d28d9] hover:underline"
                  >
                    <span>Explore Portal</span>
                    <ArrowUpRight className="size-3.5" aria-hidden="true" />
                  </Link>
                </div>
              ))}
            </div>

            <div className="gsap-reveal-item text-center">
              <Link
                href="/admin"
                className="inline-flex h-10 items-center rounded-full bg-[#12131a] px-6 text-xs font-semibold text-white transition-colors hover:bg-[#232533]"
              >
                Open Live Analytics Dashboard
              </Link>
            </div>
          </GsapScrollReveal>
        </section>

        {/* SECTION 8 — FAQ: Clarity on Implementation (Left Visual Telemetry Panel + Right Accordion) */}
        <section id="faq" className="mx-auto max-w-5xl px-6 py-16">
          <div className="mx-auto max-w-2xl text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-[#6d28d9]">
              FAQ:
            </p>
            <h2 className="mt-1 text-3xl font-semibold tracking-tight text-[#11131a] sm:text-4xl">
              Clarity on Implementation
            </h2>
            <p className="mt-2.5 text-xs text-[#525a70] sm:text-sm">
              Key safety guardrails, Open Workspace access, 3D atlas licensing, and interoperability details.
            </p>
          </div>

          <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-12">
            {/* Left Clinical Spec Visual Panel */}
            <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-[#e2e8f0] via-[#edf2f7] to-[#f3e8ff] p-7 lg:col-span-5">
              <div className="space-y-3">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1 text-[11px] font-semibold text-[#1e1b4b]">
                  <ShieldCheck className="size-3.5 text-[#6d28d9]" aria-hidden="true" />
                  Clinical Architecture Specs
                </span>
                <h3 className="text-xl font-semibold text-[#11131a]">
                  Built with Transparent Medical AI Guardrails
                </h3>
                <p className="text-xs leading-relaxed text-[#4b5563]">
                  Every metric shown inside CARE-SENSE AI comes straight from live FastAPI + SQLAlchemy queries—never simulated scores.
                </p>
              </div>

              <div className="mt-8 space-y-2.5 rounded-xl border border-white/80 bg-white/85 p-4 text-xs">
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <span className="text-[#525a70]">3D Brain Atlas</span>
                  <span className="font-semibold text-[#11131a]">Allen HRA · CC BY 4.0</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <span className="text-[#525a70]">Locales</span>
                  <span className="font-semibold text-[#11131a]">EN · हिन्दी · বাংলা</span>
                </div>
                <div className="flex items-center justify-between border-b border-slate-200/70 pb-2">
                  <span className="text-[#525a70]">Interoperability</span>
                  <span className="font-semibold text-[#11131a]">HL7 FHIR R4 + CSV</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[#525a70]">AI Sign-Off</span>
                  <span className="font-semibold text-[#6d28d9]">Mandatory Clinician Review</span>
                </div>
              </div>
            </div>

            {/* Right Interactive FAQ Accordion */}
            <div className="space-y-3 lg:col-span-7">
              {FAQ_ITEMS.map((item, idx) => {
                const isOpen = openFaq === idx;
                const panelId = `faq-panel-${idx}`;
                return (
                  <div
                    key={item.q}
                    className="rounded-xl border border-slate-200 bg-[#f8f9fc] transition-colors"
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-xs font-semibold text-[#11131a] sm:text-sm"
                    >
                      <span>{item.q}</span>
                      {isOpen ? (
                        <Minus className="size-4 shrink-0 text-[#6d28d9]" aria-hidden="true" />
                      ) : (
                        <Plus className="size-4 shrink-0 text-[#525a70]" aria-hidden="true" />
                      )}
                    </button>
                    {isOpen && (
                      <div
                        id={panelId}
                        className="px-5 pb-4 text-xs leading-relaxed text-[#525a70]"
                      >
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* SECTION 9 — Dark Obsidian Footer matching reference contrast */}
      <footer className="bg-[#0a0b10] text-slate-300">
        <div className="mx-auto max-w-6xl px-6 py-14">
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-4">
              <div className="flex items-center gap-2.5 text-white">
                <Image
                  src="/brand/caresense-mark.png"
                  alt="CARE-SENSE AI logo"
                  width={36}
                  height={36}
                  unoptimized
                  className="size-9 rounded-lg object-cover"
                />
                <span className="text-base font-bold tracking-tight">{brandName}</span>
              </div>
              <p className="max-w-xs text-xs leading-relaxed text-slate-400">
                Hospital management, MRI decision-support governance, and continuous post-operative patient recovery in one multilingual ecosystem.
              </p>
              <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                <span className="rounded-full border border-slate-700 px-2.5 py-0.5">
                  Open Workspace Mode
                </span>
                <span className="rounded-full border border-slate-700 px-2.5 py-0.5">
                  EN / HI / BN
                </span>
              </div>
              <div className="pt-1">
                <PwaInstallButton variant="footer" />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-4">
              <div>
                <p className="text-xs font-semibold text-white">Portals</p>
                <ul className="mt-3 space-y-2 text-xs text-slate-400">
                  <li>
                    <Link href="/doctor" className="hover:text-white">
                      {roleLabels.doctor}
                    </Link>
                  </li>
                  <li>
                    <Link href="/admin" className="hover:text-white">
                      {roleLabels.admin}
                    </Link>
                  </li>
                  <li>
                    <Link href="/receptionist" className="hover:text-white">
                      {roleLabels.receptionist}
                    </Link>
                  </li>
                  <li>
                    <Link href="/patient" className="hover:text-white">
                      {roleLabels.patient}
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-semibold text-white">Modules</p>
                <ul className="mt-3 space-y-2 text-xs text-slate-400">
                  <li>
                    <Link href="/doctor/mri-lab" className="hover:text-white">
                      Brain MRI Lab
                    </Link>
                  </li>
                  <li>
                    <Link href="/doctor/recovery" className="hover:text-white">
                      Recovery Command
                    </Link>
                  </li>
                  <li>
                    <Link href="/receptionist/beds" className="hover:text-white">
                      Wards &amp; Beds
                    </Link>
                  </li>
                  <li>
                    <Link href="/patient/assistant" className="hover:text-white">
                      Voice Assistant
                    </Link>
                  </li>
                </ul>
              </div>

              <div>
                <p className="text-xs font-semibold text-white">Languages</p>
                <ul className="mt-3 space-y-2 text-xs text-slate-400">
                  <li>
                    <Link href="/" locale="en" className="hover:text-white">
                      English (EN)
                    </Link>
                  </li>
                  <li>
                    <Link href="/" locale="hi" className="hover:text-white">
                      हिन्दी (HI)
                    </Link>
                  </li>
                  <li>
                    <Link href="/" locale="bn" className="hover:text-white">
                      বাংলা (BN)
                    </Link>
                  </li>
                </ul>
              </div>
            </div>

            {/* Working Quick Workspace Jump Control */}
            <div className="space-y-3 lg:col-span-4">
              <p className="text-xs font-semibold text-white">
                Quick Workspace Launcher
              </p>
              <p className="text-xs text-slate-400">
                Select any role or clinical module to jump straight into live operations.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  router.push(quickPortal);
                }}
                className="flex flex-wrap items-center gap-2"
              >
                <label htmlFor="footer-portal-select" className="sr-only">
                  Select CARE-SENSE portal
                </label>
                <select
                  id="footer-portal-select"
                  value={quickPortal}
                  onChange={(e) => setQuickPortal(e.target.value)}
                  className={cn(
                    "h-10 min-w-0 flex-1 rounded-full border border-slate-700 bg-[#14161f] px-4 text-xs text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400"
                  )}
                >
                  <option value="/doctor">Doctor Workspace</option>
                  <option value="/doctor/mri-lab">Brain Tumour MRI Lab</option>
                  <option value="/doctor/patients">Patients &amp; EMR</option>
                  <option value="/admin">Administrator &amp; Analytics</option>
                  <option value="/receptionist">Receptionist Desk</option>
                  <option value="/patient">Patient Recovery Portal</option>
                </select>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center rounded-full bg-white px-5 text-xs font-semibold text-[#0a0b10] transition-colors hover:bg-slate-200"
                >
                  Launch
                </button>
              </form>
            </div>
          </div>

          <div className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-slate-800 pt-6 text-[11px] text-slate-500">
            <p>CARE-SENSE AI · {researchNotice}</p>
            <p>Brain 3D Atlas: Allen Human Reference Atlas (CC BY 4.0)</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
