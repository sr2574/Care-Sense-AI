# CARE-SENSE AI — Motion & Interaction Guidelines

**Library:** `motion/react` (`MotionConfig reducedMotion="user"`) + CSS transitions (`tw-animate-css`).

## 1. Core Principles
1. **Purposeful Restraint:** Motion communicates spatial continuity (drawer entry, modal reveal, toast feedback, assistant listening state) and **never** delays access to clinical data or critical alerts.
2. **Global Accessibility Gate:** `<MotionConfig reducedMotion="user">` wraps `AppProviders`, supplemented by `useReducedMotion()` and `@media (prefers-reduced-motion: reduce)` CSS resets.
3. **Zero Overlap:** Never combine Tailwind `transition-all` / `scale-*` utilities with `motion.*` props on the same DOM node.

## 2. Standard Timing & Physics Specs

| Surface | Motion Spec | Reduced-Motion Fallback |
| :--- | :--- | :--- |
| **Buttons / Inputs / Chips** | CSS `150ms cubic-bezier(0.2, 0, 0, 1)` color/border transitions | Instant / `<=100ms` color fade |
| **Drawers & Modals** | Backdrop `200ms` fade; panel `duration: 0.24s, ease: [0.22, 1, 0.36, 1]` | `150ms` opacity fade only (`x: 0`, `y: 0`) |
| **Toasts** | `y: 12 -> 0`, `opacity: 0 -> 1` (`0.22s`) inside `<AnimatePresence>` | `150ms` opacity fade (`y: 0`) |
| **Skeleton Loaders** | Subtle CSS opacity pulse (`0.55 <-> 1.0`, `1.5s`) matching target footprint | Static muted surface (`animation: none`) |
| **Voice Assistant Listening** | Gentle ring/scale (`1.0 -> 1.12`) + text status `"Listening..."` | Static high-contrast active border + text label; zero pulse |
| **3D Care Continuum (Landing)** | `frameloop="demand"`, smooth camera/node focus transition on stage click | Automatically renders static 2D SVG diagram |
