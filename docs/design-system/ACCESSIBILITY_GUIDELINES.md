# CARE-SENSE AI — WCAG 2.2 Level AA Accessibility Guidelines

**Target:** WCAG 2.2 Level AA across English (`en`), Hindi (`hi`), and Bengali (`bn`).

## 1. Non-Negotiable Engineering Rules
1. **Focus Management (2.4.3, 2.4.7, 2.4.11):** All modals/dialogs/drawers/command palettes use `@base-ui/react` (`Dialog` / `AlertDialog`) for focus trapping, `Escape` dismissal, and trigger focus restoration. Sticky headers reserve `scroll-margin-top` so focused elements are never obscured.
2. **Touch & Target Sizing (2.5.8 / Healthcare 44px Standard):** Patient Portal interactive buttons, pain scale chips, care tasks, and mobile nav controls enforce `min-h-11` (`44px`) with `>=8px` gap.
3. **No Drag-Only Flows (2.5.7):** Pain scores, appointment dates, and table sorting rely on direct tap buttons/inputs/selects—never drag-only sliders or swipe-only dismissals.
4. **Non-Color Status Encoding (1.4.1):** Every `StatusPill`, alert severity, and bed status pairs color with a Lucide icon + explicit text label (`Critical`, `Warning`, `Stable`, `Info`).
5. **Accessible Charts & Tables (1.3.1):** Every Recharts chart has `role="img"` + `aria-label` + a 1-click **"View as Data Table"** toggle; every table uses semantic `<thead>`, `<th scope="col">`, and `<caption class="sr-only">`.
6. **Consistent Emergency Help (3.2.6):** The non-AI Emergency Help (`112 / 108`) button stays anchored in the same sidebar/header slot on every portal screen.
7. **Indic Script Fidelity:** Dynamic `<html lang={locale}>`, `Noto Sans Devanagari` / `Noto Sans Bengali` >= 400 weight, `letter-spacing: normal`, and `line-height >= 1.55`.
8. **Automated & Manual Gate:** Every component suite runs `vitest-axe` (`toHaveNoViolations()`); manual keyboard + zoom checks are logged in `docs/ACCESSIBILITY_AUDIT.md`.
