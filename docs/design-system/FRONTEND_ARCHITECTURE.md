# CARE-SENSE AI — Component-Based Frontend Architecture

## 1. Layered Directory Organization (`apps/web/src/`)

```text
apps/web/src/
├── app/[locale]/             # Next.js App Router pages, loading.tsx, error.tsx, globals.css
├── components/
│   ├── ui/                   # Domain-agnostic @base-ui/react primitives (button, card, input, label, dialog, sheet, toast)
│   ├── layout/               # AppShell (with notifications + role switcher), PortalGate, CommandPalette (⌘K)
│   ├── shared/               # StatusPill, QueryStateView (skeleton/error/empty), PrintButton
│   ├── charts/               # ChartContainer (tokenized Recharts + accessible Data Table toggle)
│   ├── tables/               # DataTable (TanStack Table with sort, pagination, filter support)
│   ├── clinical/             # PatientBanner (persistent MRN + allergies), PrintableSummary
│   └── webgl/                # Lazy-loaded CareContinuumScene (R3F v9) + EcosystemSvgFallback
├── features/
│   ├── hms/                  # AdminWorkspace, DoctorWorkspace, ReceptionistWorkspace, PatientWorkspace + hmsApi
│   └── platform/             # MriLabPanel, RecoveryCommandPanel, PatientRecoveryPanel, MultilingualAssistantPanel + platformApi
├── hooks/                    # useDebounce, useMounted
├── i18n/                     # next-intl routing, navigation, request config (en, hi, bn)
├── lib/                      # api-client (AbortSignal + role-scoped), query-keys, currency (paise Decimal helper), motion
└── schemas/                  # Zod validation schemas for RHF forms
```

## 2. Engineering Rules
1. **Role-Scoped Query Keys:** All React Query keys derive from `queryKeys.hms(role)` / `queryKeys.platform(role)` to eliminate cross-role cache bleed when switching workspaces.
2. **Abortable Fetch + Debounced Search:** `apiRequest` accepts `signal?: AbortSignal`; search inputs use `useDebounce(250ms)`.
3. **Exact Decimal Currency Math:** Billing balance helpers convert `"1200.00"` strings to integer paise (`BigInt` / integer cents) for subtraction—never floating-point `Number`.
4. **Strict Single Headless Primitive Layer:** `@base-ui/react` only; zero `@radix-ui/*` imports.
5. **Isolated Dynamic WebGL:** Three.js / R3F v9 is imported strictly inside `components/webgl/` via `next/dynamic(..., { ssr: false })`.
