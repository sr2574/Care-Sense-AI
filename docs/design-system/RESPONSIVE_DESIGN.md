# CARE-SENSE AI — Responsive Design & Breakpoint Strategy

## 1. Breakpoints
- **Mobile (`320px – 767px`):** Primary design surface for **Patient Portal** (single-column priority cards, `>=44px` tap targets, full-width CTAs, slide-out mobile drawer navigation).
- **Tablet (`768px – 1023px`):** Two-column summary grids, compact sidebar (`w-64`), scrollable table wrappers (`overflow-x-auto`) with `tabindex="0"`.
- **Laptop / Desktop (`1024px – 1440px+`):** **Doctor** 40/60 split-screen EMR + charting layout, **Receptionist** side-by-side intake & scheduling desk, **Admin** 4-card KPI strip + analytics & audit tables.

## 2. Layout & Reflow Rules (WCAG 1.4.10)
- Zero horizontal page overflow down to `320px` width (400% zoom equivalent).
- Complex TanStack Tables wrap in `overflow-x-auto` containers with visible borders and compact mobile summaries where needed.
- Bengali (`bn`) and Hindi (`hi`) strings typically expand 10–25% vertically/horizontally compared to English: all nav links, pills, and buttons use `flex-wrap`, `min-h-11`, and flexible heights (never fixed `h-8` truncation on Indic labels).
- Print stylesheet (`@media print`) hides sidebar/header chrome (`print:hidden`) so Patients and Doctors can cleanly print Prescriptions, Care Plans, and Invoices.
