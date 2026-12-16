# Accessibility Statement

## Commitment

**CARE-SENSE AI** is committed to meeting **WCAG 2.2 Level AA** accessibility standards across all clinical, operational, and patient-facing portals (`Doctor`, `Patient`, `Receptionist`, `Hospital Administrator`), with special focus on elderly and non-technical patients recovering at home.

---

## Accessibility Measures Implemented

- **Keyboard & Focus Navigation:** Skip-to-main-content link, semantic landmark regions (`<header>`, `<nav>`, `<main>`), `Ctrl+K` command palette, `Ctrl+B` sidebar toggle, and accessible `@base-ui/react` dialogs/drawers with focus trapping.
- **Touch & Elderly-Friendly Controls:** Minimum `44px` (`min-h-11`) touch targets on mobile navigation, recovery check-in pain/fatigue buttons (explicit selection with zero false-normal defaults), and clean single-row mobile app bar with slide-over domain drawer.
- **Multilingual Typography:** Full localization in **English**, **Hindi (`हिन्दी`)**, and **Bengali (`বাংলা`)** using `Noto Sans Devanagari` and `Noto Sans Bengali` with proper Indic script shaping.
- **Multimodal & Reduced Motion:**
  - Speech-to-text voice assistant includes an editable transcript box and full keyboard text fallback.
  - Data visualizations in `ChartContainer` provide a 1-click **"View data table"** toggle.
  - 3D anatomical views honor `prefers-reduced-motion` and provide an interactive 2D SVG diagram fallback when WebGL is unavailable.
  - Status badges pair semantic icons and text labels rather than relying on color alone.
- **Automated Testing:** Verified continuously via `vitest-axe` (`axe-core`) with zero violations across foundation, HMS, and UI test suites (see [docs/ACCESSIBILITY_AUDIT.md](docs/ACCESSIBILITY_AUDIT.md)).

---

## Supported Environments

- **Desktop Browsers:** Chrome, Edge, Firefox, Safari (latest 2 versions)
- **Mobile Browsers / PWA:** Android Chrome, iOS Safari (Add to Home Screen / standalone PWA)
- **Assistive Technologies:** Keyboard-only navigation, OS reduced-motion preferences, screen-reader landmarks & ARIA live regions

---

## Known Limitations

- Dedicated manual QA passes with NVDA / JAWS / VoiceOver screen readers across all dynamic charts are scheduled prior to any clinical pilot.
- The internal team study guide (`/understanding`) is excluded from main portal navigation and provided for presentation preparation.

---

## Reporting Accessibility Barriers

If you encounter an accessibility barrier in any portal or workflow, please open a GitHub issue using our [Bug Report template](.github/ISSUE_TEMPLATE/bug_report.yml) with the `accessibility` label, describing the route, browser/device, assistive technology used, and steps to reproduce.
