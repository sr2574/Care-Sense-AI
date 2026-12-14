# CARE-SENSE AI — Provisional Design System & Accessibility Strategy

**Status:** Provisional Clinical Design Language (ready to adapt immediately if UI references or branding assets are supplied)  
**Target Standard:** WCAG 2.2 Level AA  
**Supported Scripts:** Latin (English), Devanagari (Hindi), Bengali (Bangla)

---

## 1. Visual Philosophy & Restraint Rules

Inspired by precision SaaS systems (Linear, Stripe, Vercel) paired with clinical calm:
- **Surfaces over Chrome:** Light neutral clinical canvas (`#F8FAFC` / `#FFFFFF`) with crisp `1px` borders instead of heavy drop shadows, neon gradients, or decorative glassmorphism.
- **Intentional Single Accent:** Restrained clinical teal/blue primary accent (`#0F766E` / `#0284C7` family in light mode; calibrated contrast in dark mode) reserved for primary actions, active navigation, and focus indicators.
- **Role-Differentiated Layouts:**
  - **Admin / Doctor / Receptionist Portals:** Precision 240px collapsible sidebar, top breadcrumb/search/`⌘K` bar, compact scannable TanStack Tables, split inspection drawers, and calm Recharts trend panels.
  - **Patient Portal:** Mobile-first single-column priority cards (`>= 44px` touch targets), large readable labels, daily checklist cards, persistent non-AI Emergency Help link, and floating/dedicated Multilingual Assistant launcher.

---

## 2. Provisional Semantic Design Tokens

| Token | Light Mode Purpose | Dark Mode Purpose | Contrast / Usage Rule |
| :--- | :--- | :--- | :--- |
| `--background` | `#F8FAFC` clinical neutral canvas | `#0B1117` low-glare slate | Never pure `#000000` in clinical dark views |
| `--card` / `--surface` | `#FFFFFF` crisp elevated surface | `#111923` bordered card | Separated by `1px solid var(--border)` |
| `--foreground` | `#0F172A` primary text | `#F1F5F9` primary text | `>= 7:1` body contrast |
| `--muted-foreground` | `#475569` metadata/labels | `#94A3B8` metadata/labels | Always `>= 4.5:1` AA contrast |
| `--primary` | `#0F766E` clinical teal | `#2DD4BF` calibrated teal | Primary CTAs & active states only |
| `--status-stable` | `#15803D` + subtle tint | `#4ADE80` + subtle tint | Always paired with text + icon (`CheckCircle2`) |
| `--status-warning` | `#B45309` + subtle tint | `#FBBF24` + subtle tint | Always paired with text + icon (`AlertTriangle`) |
| `--status-critical` | `#B91C1C` + subtle tint | `#F87171` + subtle tint | Always paired with text + icon (`AlertOctagon`) |
| `--status-info` | `#0369A1` + subtle tint | `#38BDF8` + subtle tint | Informational / pending clinical review |

---

## 3. Typography & Multilingual Script Strategy

- **English / Numeric Data:** `Geist` / `Inter` with `font-variant-numeric: tabular-nums` on all vitals, timestamps, invoice amounts, and queue tokens.
- **Hindi (Devanagari):** `Noto Sans Devanagari` loaded cleanly via font subsets (`<html lang="hi">`).
- **Bengali (Bangla):** `Noto Sans Bengali` loaded cleanly via font subsets (`<html lang="bn">`).
- **Line Height & Sizing:** Minimum `14px` (`0.875rem`) for dense clinical table metadata, `16px` (`1rem`) minimum for Patient Portal body copy, and generous `1.55–1.65` line height for Devanagari and Bengali matras/diacritics.

---

## 4. Component & Motion Architecture

- **Primary Foundation:** `shadcn/ui` (`src/components/ui/*`) customized cleanly for healthcare primitives (`PatientIdentityBanner`, `ClinicalAlertBanner`, `VitalMetricCard`, `RecoveryTimeline`, `MedicalImageReviewPanel`, `MultilingualAssistantDrawer`, `EmptyState`, `ErrorState`).
- **Motion Discipline:** Motion.dev (`<MotionConfig reducedMotion="user">`) for smooth drawer/dialog/tab transitions and subtle recording pulse. **Never** animate critical clinical values, alert banners, or medical images in ways that delay readability.
- **Chart Accessibility:** Every Recharts trend chart provides a descriptive `aria-label` summary and an adjacent toggleable **View as Data Table** representation.

---

## 5. WCAG 2.2 Level AA Verification Plan

- Full keyboard navigation across tables, dialogs, date pickers, and voice controls (`Tab`, `Enter`, `Escape`, `Arrow` keys).
- Visible `:focus-visible` ring on every interactive control (`>= 3:1` contrast).
- Skip-to-main-content link, landmark regions (`<nav>`, `<main>`, `<aside>`), and `aria-live="polite"` / `assertive` announcements for clinical alert queues and assistant states.
- Automated `axe-core` checks in Vitest & Playwright + manual keyboard, zoom (`200%`), high-contrast, and EN/HI/BN verification logged in `docs/ACCESSIBILITY_AUDIT.md`.
