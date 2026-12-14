# CARE-SENSE AI — Centralized Design System Specification

**Visual Direction:** Precision Clinical SaaS — Light neutral surfaces, restrained clinical teal accents, crisp `1px` borders, semantic icon+text statuses, and native multilingual Indic typography (`English`, `हिन्दी`, `বাংলা`).

---

## 1. Color & Surface Tokens (`globals.css` CSS Variables)

| Token | Light Value | Dark Value | Contrast / Semantic Rule |
| :--- | :--- | :--- | :--- |
| `--background` | `#F8FAFC` | `#0B1117` | Primary canvas (`>= 7:1` foreground contrast) |
| `--card` | `#FFFFFF` | `#111923` | Crisp bordered panels (`1px solid var(--border)`) |
| `--foreground` | `#0F172A` | `#F1F5F9` | Primary clinical & patient text |
| `--muted` | `#F1F5F9` | `#1E293B` | Subtle table headers & skeleton surfaces |
| `--muted-foreground` | `#475569` | `#94A3B8` | Metadata labels (`>= 4.5:1` WCAG AA) |
| `--primary` | `#0F766E` | `#2DD4BF` | Primary clinical CTAs, active nav, focus rings |
| `--primary-foreground` | `#FFFFFF` | `#042F2E` | Text on primary fill |
| `--border` | `#E2E8F0` | `#1E293B` | Structural `1px` separation over heavy shadows |
| `--destructive` | `#B91C1C` | `#F87171` | Critical clinical alerts & destructive actions |
| `--status-stable-*` | Emerald (`#047857` on `#ECFDF5`) | `#6EE7B7` on `#064E3B/40` | Paired with `CheckCircle2` icon |
| `--status-warning-*` | Amber (`#B45309` on `#FFFBEB`) | `#FCD34D` on `#78350F/40` | Paired with `AlertTriangle` icon |
| `--status-critical-*` | Red (`#B91C1C` on `#FEF2F2`) | `#FCA5A5` on `#7F1D1D/40` | Paired with `AlertOctagon` icon |
| `--status-info-*` | Sky (`#0369A1` on `#F0F9FF`) | `#7DD3FC` on `#0C4A6E/40` | Paired with `Info` icon |

### Chart Palette Tokens
- `--chart-1`: `var(--primary)` (Pain / Primary Metric)
- `--chart-2`: `var(--destructive)` (Temperature / Critical Threshold)
- `--chart-3`: `#0284C7` (SpO₂ / Secondary Vital)
- `--chart-4`: `#7C3AED` (Adherence / Operational Throughput)

---

## 2. Typography & Multilingual Indic Safety
- **Fonts:** `Geist` (`--font-geist-sans`), `Geist Mono` (`--font-geist-mono`), `Noto Sans Devanagari` (`--font-noto-devanagari`), `Noto Sans Bengali` (`--font-noto-bengali`).
- **Numeric Precision:** `.tabular-nums` applied to all MRNs, vitals, timestamps, queue tokens, and `₹` monetary amounts.
- **Indic Typography Rule:**
  ```css
  :lang(bn), :lang(hi) {
    letter-spacing: normal;
    word-spacing: normal;
    line-height: 1.6;
  }
  ```
  Body copy minimum `16px` in Patient Portal; headings/buttons minimum `1.35` line-height with no `overflow: hidden` clipping vowel *matras*.

---

## 3. Spacing, Radius, Borders, Shadows & Focus
- **Spacing Baseline:** `4px` / `8px` grid (`p-4`/`p-5` cards, `gap-4`/`gap-6` grids, `min-h-11` (`44px`) touch targets in Patient Portal & mobile controls).
- **Border Radius:** `--radius: 0.5rem` (`8px` cards, `6px` buttons/inputs; no bubbly pill-everything cards).
- **Borders vs. Shadows:** Default `1px solid var(--border)`; subtle `shadow-sm`/`shadow-lg` reserved strictly for floating overlays (`Dialog`, `Drawer`, `CommandPalette`, `Toast`).
- **Focus Ring:** `:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }` + `scroll-margin-top: 5rem` so sticky headers never obscure focused elements (WCAG 2.4.11).
