# Component Library Ecosystem Evaluation (Agent 3)

**Evaluated:** `shadcn/ui`, `Base UI` (`@base-ui/react`), `Radix UI`, `Tailwind CSS v4`, `Motion`, `React Aria`, `Origin UI / Coss UI`, `Magic UI`, `Aceternity UI`, `Lucide React`, `TanStack Table v9`, `Recharts v3`.

---

## 1. Primary Foundation & Compatibility Rules

| Library | Official URL | Verdict | Rationale |
| :--- | :--- | :--- | :--- |
| **`@base-ui/react` (`^1.9.0`)** | [base-ui.com](https://base-ui.com/) | **ADOPT** | Already installed & active in `apps/web`; React 19 native; `Dialog`, `AlertDialog`, `Tabs`, `Select`, `Toast`, `render` composition, WAI-ARIA focus/Esc handling |
| **`shadcn/ui` (Base UI code-ownership)** | [ui.shadcn.com](https://ui.shadcn.com/) | **ADOPT** | Full code ownership in `src/components/ui/*` using `data-slot`, `cva`, and `cn` |
| **Tailwind CSS v4 + `tw-animate-css`** | [tailwindcss.com](https://tailwindcss.com/) | **ADOPT** | CSS-first `@theme inline` tokens mapped to light/dark clinical variables |
| **TanStack Table v9 (`^9.3.1`)** | [tanstack.com/table/latest](https://tanstack.com/table/latest) | **ADOPT** | React 19 / Compiler compatible (`useLegacyTable` or `useTable`); powers sortable/paginated patient, queue, and audit tables |
| **Recharts v3 (`^3.11.3`)** | [recharts.org](https://recharts.org/) | **ADOPT** | React 19 native; paired with tokenized CSS vars & mandatory accessible Data Table toggles |
| **Lucide React (`^1.91.0`)** | [lucide.dev](https://lucide.dev/) | **ADOPT** | Tree-shakable crisp clinical icons (`aria-hidden="true"` when paired with labels) |
| **Motion (`^15.0.2`, `motion/react`)** | [motion.dev](https://motion.dev/) | **ADAPT** | Restrained drawer/panel/assistant transitions under `<MotionConfig reducedMotion="user">` |
| **Origin UI / Coss UI** | [coss.com/ui](https://coss.com/ui) | **ADAPT** | Only adapt Base UI (`coss.com/ui`) input/filter patterns using local tokens; reject Radix snippets |
| **Radix UI (`@radix-ui/*`)** | [radix-ui.com](https://www.radix-ui.com/) | **AVOID** | Mixing Radix alongside Base UI duplicates focus-trap/portal managers and `asChild` vs `render` APIs |
| **React Aria Components** | [react-spectrum.adobe.com/react-aria](https://react-spectrum.adobe.com/react-aria/) | **AVOID** | Incompatible prop/render architecture with Base UI; unnecessary duplication |
| **Magic UI / Aceternity UI** | [magicui.design](https://magicui.design/), [ui.aceternity.com](https://ui.aceternity.com/) | **AVOID** | Decorative glow/3D marketing noise violates clinical visual restraint & contrast |

## 2. Strict Architecture Guardrail
**Single Headless Primitive Rule:** Every accessible interactive primitive (`Button`, `Dialog`, `AlertDialog`, `Sheet`, `Select`, `Tabs`, `Toast`) in `apps/web/src/components/ui/` uses **`@base-ui/react`** exclusively.
