# CARE-SENSE AI — Pre-Enhancement Frontend UX & Architecture Audit

**Conducted By:** Agents 7 & 8 (Frontend Architecture, Performance & UX Audit) across all `apps/web/src/` files.

## Prioritized Findings (Targeted for Remediation in Phases E–I)

| Priority | Area | Finding in Existing Codebase | Remediation |
| :--- | :--- | :--- | :--- |
| **P0** | Data Integrity | Unscoped React Query keys (`["hms", "patients"]`) + pathname-inferred role risked 30s cross-role cache bleed | Add `query-keys.ts` scoped by `role` and pass explicit `role` to every `hmsApi` call |
| **P0** | Async UX | Zero loading skeletons, query error/retry banners, mutation `onError` toast feedback, or empty states | Add `ToastProvider`, `QueryStateView` skeletons/errors/empty states, and `isPending` button locks |
| **P0** | Clinical Safety | `DoctorWorkspace` omitted `allergies`, `diagnoses`, `admissions`, and SOAP `notes`; SOAP & Rx fields were hardcoded | Add persistent `PatientBanner` with allergies, render full EMR, un-hardcode SOAP + multi-item Rx |
| **P0** | Patient Safety | `PatientRecoveryPanel` pre-filled normal `pain=3`, `temp=36.9`, `spo2=98`, `medTaken=true` defaults & used number input for pain | Remove false-normal defaults; add tactile `>=44px` 0–10 pain buttons + fatigue/wound inputs |
| **P0** | Localization | Domain portals hardcoded English strings despite `en`/`hi`/`bn` setup | Extract full portal, recovery, MRI, and notification copy to `messages/{en,hi,bn}.json` |
| **P0** | Accessibility | Emergency modal lacked focus trap/`Esc`; Theme toggle hydrated `<Moon>` vs `<Sun>` mismatch | Replace modal with `@base-ui/react/dialog`; add `mounted` guard on theme toggle |
| **P1** | Navigation | Admin `"Wards & Beds"` pointed to `#automation`; Doctor `"Care Plans"` pointed to consultation form; no `⌘K` palette | Fix nav anchors, add `CommandPalette` (`⌘K`), add active hash highlighting |
| **P1** | Receptionist | Appointment time hardcoded (`now + 1h`), queue board missing, invoice creation & payment method missing, float currency math | Add date/time/duration picker, queue list, bed admission form, invoice creator + paise math + receipt |
| **P1** | Doctor Workflow | Clicking patient in `RecoveryCommandPanel` didn't sync `selectedPatientId`; MRI preview & `Escalate` button missing | Sync `selectedPatientId` via callback; add private MRI `blob:` preview + `Escalate` + Care Plan form |
| **P1** | Landing Story | Static cards only; no visual representation of Hospital → Doctor → Patient → AI → Recovery ecosystem | Add lazy-loaded R3F v9 `CareContinuumScene` with accessible stage tabs & 2D SVG fallback |
