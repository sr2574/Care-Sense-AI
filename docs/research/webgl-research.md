# WebGL & 3D Experience Research Report (Agent 4)

**Ecosystems Evaluated:** Three.js ([threejs.org](https://threejs.org/)), React Three Fiber ([r3f.docs.pmnd.rs](https://r3f.docs.pmnd.rs/)), and Drei ([drei.docs.pmnd.rs](https://drei.docs.pmnd.rs/)).

---

## 1. React 19.3.1 & Next.js 16 Compatibility Findings
- **`@react-three/fiber@8` & `@react-three/drei@9` (AVOID):** Built for React 18; fail peer-dependency and fiber reconciler checks on React `19.3.1`.
- **`@react-three/fiber@9` & `@react-three/drei@10` (ADOPT selectively):** Official React 19 compatible releases (`ThreeElements`, StrictMode cleanup, `Canvas` `fallback`, `dpr`, `frameloop="demand"`).
- **Bundle Isolation:** `three` + `@react-three/fiber` adds ~190–250 KB gzipped. Must **never** load in shared layouts or clinical portal routes—isolate strictly behind `next/dynamic(..., { ssr: false })` on the landing page (`/[locale]`).

## 2. Purposeful CARE-SENSE AI WebGL Scope
- **Adopted Use Case — Landing Page Interactive Care Continuum (`Hospital → Doctor → Patient → Medical AI → Recovery → Continuous Care`):**
  - Clean architectural 3D node-and-arc spatial visualization using lightweight procedural Three.js geometry (zero heavy `.glb` asset downloads, zero real-time shadow maps or multi-pass bloom).
  - Paired with accessible HTML stage selector buttons outside the `<canvas aria-hidden="true">` so mouse, touch, keyboard, and screen-reader users inspect every care stage equally.
- **Strictly Prohibited Uses:** Clinical forms, TanStack data tables, Recharts vital graphs, Role navigation, and 2D MRI classification views (never fabricate 3D volumetric segmentation from 2D PNG/JPEG models).

## 3. GPU Cleanup, Fallback & Reduced-Motion Engineering Rules
1. Clamp device pixel ratio: `<Canvas dpr={[1, 2]}>` with `powerPreference: "default"`.
2. Use `frameloop="demand"` or pause animation when off-screen (`IntersectionObserver`) or when `prefers-reduced-motion: reduce` is active.
3. Wrap in a React `ErrorBoundary` + `WebGL` capability check + `webglcontextlost` listener + `<Canvas fallback={<EcosystemSvgFallback />}>` rendering an identical accessible 2D SVG Care Continuum diagram.
4. Explicitly `.dispose()` imperative `BufferGeometry`, `Material`, and `Texture` instances on unmount (or rely on R3F declarative JSX disposal).
