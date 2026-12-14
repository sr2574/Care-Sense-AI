# CARE-SENSE AI — Prioritized UI/UX Enhancement Roadmap

1. **Wave 1 — Core Foundation & Design System Hardening (`Phases E–F`):**
   - Update `globals.css` with chart tokens, Indic `:lang(hi)`/`:lang(bn)` resets, `scroll-margin-top`, and `@media print` rules.
   - Build Base UI primitives (`dialog.tsx` + `AlertDialog`, `sheet.tsx`, `toast.tsx`, `skeleton.tsx`), `QueryStateView`, `ChartContainer`, `CommandPalette` (`⌘K`), and `PatientBanner`.
   - Fix `api-client.ts` (`AbortSignal` + explicit `role`), `query-keys.ts`, `useDebounce`, integer-paise currency helpers, and `AppShell` nav links + theme hydration.
2. **Wave 2 — Full Multilingual Copy & Role-Specific UX Upgrades (`Phases F & H`):**
   - Expand `messages/{en,hi,bn}.json` to cover Patient Portal, Recovery, Care Plans, Assistant, and shared UI labels.
   - Upgrade **Doctor Portal** (persistent `PatientBanner` with allergies, 40/60 split EMR + un-hardcoded SOAP/multi-item Rx + Care Plan creator + printable summary + MRI private `blob:` preview + synced `RecoveryCommandPanel` + Escalate).
   - Upgrade **Receptionist Portal** (debounced search, real date/time/duration picker, appointment list + cancel confirmation, live queue board, ward/bed admission form, invoice creator + payment selector + printable receipt).
   - Upgrade **Patient Portal** (100% EN/HI/BN localized, `>=44px` tactile 0–10 pain buttons without pre-filled normal defaults, fatigue/wound selectors, recovery trend chart + table toggle, clinician-released imaging reports, printable Rx/care plan, TTS playback on Assistant).
   - Upgrade **Admin Portal** (Staff directory & provisioning, Model Registry & Clinical Rules governance, timestamped/filterable Audit Table with CSV export, Ward/Bed utilization, Analytics breakdown).
3. **Wave 3 — Purposeful Lazy-Loaded WebGL Ecosystem (`Phase G`):**
   - Install `three`, `@types/three`, `@react-three/fiber@^9`, `@react-three/drei@^10`.
   - Build `CareContinuumSection` (`next/dynamic(..., { ssr: false })`) on `/[locale]` landing page with interactive 5-node care journey, `dpr={[1, 2]}`, `frameloop="demand"`, `webglcontextlost` & `prefers-reduced-motion` handling, and 2D SVG fallback.
4. **Wave 4 — Verification, Playwright/A11y/Perf Checks & Docs Sync (`Phases I–J`):**
   - Run `tsc --noEmit`, `eslint`, `vitest` + `vitest-axe`, `next build`, `pytest`, bundle/chunk inspection, and live browser/HTTP checks across all routes.
