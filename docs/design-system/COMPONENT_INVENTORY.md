# CARE-SENSE AI — Component Inventory & API Reference

All interactive UI primitives use **`@base-ui/react`** + **`cva`** + **`cn`** (`src/components/ui/*`).

| Component | Path | Purpose & Key Props | Variants / States | Accessibility Requirements |
| :--- | :--- | :--- | :--- | :--- |
| **`Button`** | `components/ui/button.tsx` | Primary action trigger (`variant`, `size`, `isLoading`, `disabled`) | `default`, `outline`, `secondary`, `ghost`, `destructive`; `default` (`40px`), `touch` (`44px`), `sm`, `lg`, `icon` | Visible `:focus-visible` ring; icon-only requires `aria-label`; `disabled` during pending mutations |
| **`Card`** | `components/ui/card.tsx` | Surface container (`Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`) | Crisp `1px` border | Semantic `<h2>`/`<h3>` inside `CardTitle` |
| **`Dialog` / `AlertDialog`** | `components/ui/dialog.tsx` | `@base-ui/react/dialog` & `/alert-dialog` modal overlays (`open`, `onOpenChange`, `title`, `description`) | Standard modal & destructive confirmation (`AlertDialog`) | Focus trap, `Escape` dismissal, focus restoration, `aria-labelledby` |
| **`Sheet` (Drawer)** | `components/ui/sheet.tsx` | Slide-over side panel for EMR inspection, receipt preview, SOAP note history | `side="right" \| "left"` | Focus trap, `Escape` close, reduced-motion fade fallback |
| **`ToastRegion`** | `components/ui/toast.tsx` | Non-blocking feedback toasts (`toast.success`, `toast.error`, `toast.info`) | `success`, `error`, `info` | `aria-live="polite"` (`role="status"`), `>=44px` close button (never swipe-only) |
| **`StatusPill`** | `components/shared/status-pill.tsx` | Semantic status indicator (`tone`, `label`) | `stable`, `warning`, `critical`, `info` | Always pairs Lucide icon (`aria-hidden="true"`) + text label (WCAG 1.4.1) |
| **`QueryStateView`** | `components/shared/query-state.tsx` | Unified loading skeleton, error+retry, and onboarding/filter-reset empty state | `isLoading`, `isError`, `isEmpty`, `onRetry` | `aria-busy="true"` skeletons; suppresses empty flash while loading |
| **`ChartContainer`** | `components/charts/chart-container.tsx` | Tokenized Recharts wrapper with synchronized accessible Data Table toggle | `title`, `ariaLabel`, `tableColumns`, `tableRows` | `role="img"` + `aria-label` + 1-click **"View as Data Table"** toggle |
| **`DataTable`** | `components/tables/data-table.tsx` | TanStack Table grid with clickable sort headers, client pagination, empty/loading support | `columns`, `data`, `pageSize`, `onRowClick` | `<table>`, `<caption class="sr-only">`, `<th scope="col">`, `aria-sort` |
| **`CommandPalette`** | `components/layout/command-palette.tsx` | `⌘K` global quick-jump & patient MRN lookup dialog | Keyboard `↑/↓/Enter/Esc` + visible topbar trigger | Base UI Dialog semantics + keyboard list navigation |
| **`PatientBanner`** | `components/clinical/patient-banner.tsx` | Persistent OpenMRS-inspired sticky header (`patient`, `allergies`, `activeProgramme`) | Allergy warning chips (`critical` / `warning`) | `<dl>/<dt>/<dd>` semantic demographics; allergies prominently labeled |
| **`EcosystemCanvas`** | `components/webgl/ecosystem-section.tsx` | Lazy-loaded R3F v9 3D `Hospital → Doctor → Patient → AI → Recovery` visual | Interactive WebGL + SVG static fallback | `aria-hidden="true"` canvas + accessible HTML stage tabs + reduced-motion fallback |
