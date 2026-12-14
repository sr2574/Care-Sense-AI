# CARE-SENSE AI — Accessibility Audit (WCAG 2.2 Level AA)

**Last Verified:** 2026-12-12

## Automated Checks (`vitest-axe` / `axe-core`)
- `StatusPill`: Passed (`0` violations) — pairs semantic icons + text labels (never color alone).
- `DataTable`: Passed (`0` violations) — semantic `<table>`, `<caption class="sr-only">`, `<th scope="col">`, `aria-sort` column controls, and keyboard-accessible pagination.
- `AppShell` (English, Hindi, Bengali): Passed (`0` violations) — skip-to-main-content link, landmark regions, `@base-ui/react/dialog` Emergency modal (`112 / 108`), `@base-ui/react/dialog` mobile drawer + Notification Sheet, `Ctrl+K` Command Palette, hydration-safe theme toggle, Indic `:lang(hi)` / `:lang(bn)` font shaping (`letter-spacing: normal`).
- `PatientWorkspace` & `PatientRecoveryPanel`: Passed (`0` violations) — localized in EN/HI/BN, `min-h-11` (`>=44px`) tactile 0–10 pain/fatigue buttons with zero false-normal defaults, `@base-ui/react/alert-dialog` appointment cancel confirmations, explicit labels, text fallback + TTS reply playback alongside voice input.
- `PatientBanner`: Passed (`0` violations) — semantic `<dl>/<dt>/<dd>` metadata and prominent icon + text allergy chips.
- `ChartContainer`: Passed (`0` violations) — `role="img"` + `aria-label` chart wrapper paired with 1-click **"View data table"** toggle across Admin, Doctor Recovery, and Patient Recovery views.
- `CareContinuumSection`: Passed (`0` violations) — lazy-loaded 3D R3F canvas marked `aria-hidden="true"`, interactive accessible HTML `role="tab"` stage selector + `aria-live="polite"` panel, automatic `prefers-reduced-motion` and WebGL 2D SVG diagram fallback.
- `MriLabPanel`: Passed (`0` violations) — explicit file/indication labels, mandatory preliminary disclaimer, and RBAC-protected `blob:` image preview dialog.
- `MultilingualAssistantPanel`: Passed (`0` violations) — editable transcript input, visible recording indicator, quick prompt chips, and text fallback.

## Manual Verification Scope & Gaps
- Automated `vitest-axe` checks cover all 11 component tests with `0` violations.
- Dedicated live NVDA/JAWS screen-reader and Playwright interactive headless browser runs were not executed automatically on this host because Chrome remote debugging was unavailable; scheduled for pre-clinical pilot QA.
