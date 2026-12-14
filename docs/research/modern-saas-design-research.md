# Modern SaaS Design Research Report (Agent 2)

**Platforms Researched:** Linear ([linear.app](https://linear.app/)), Stripe ([stripe.com](https://stripe.com/)), Vercel Geist ([vercel.com/geist](https://vercel.com/geist)), Notion ([notion.so](https://www.notion.so)), Framer ([framer.com](https://www.framer.com/)), and Raycast ([developers.raycast.com](https://developers.raycast.com)).

---

## 1. Extractable SaaS Engineering & Interaction Principles

1. **Hairline Borders & Surface Steps (Linear / Vercel):** Replace heavy drop shadows and glassmorphism with `1px` crisp structural borders (`var(--border)`) and subtle background elevation (`#F8FAFC` canvas vs `#FFFFFF` cards).
2. **Jobs-to-be-Done IA & `tabular-nums` (Stripe):** Organize navigation around clinical/operational jobs rather than DB table names. Enforce `font-variant-numeric: tabular-nums` on every vital sign, MRN, queue token, timestamp, and `₹` invoice balance.
3. **Command-First Speed with Visible Affordances (Linear / Raycast):** Provide a `⌘K` Command Palette for staff (`Search patients, switch portals, jump to MRI Lab…`) paired with a visible top-bar trigger (`Search… ⌘K`) so mouse/touch users have equal access.
4. **Anti-Flicker Loading & Diagnostic Empty States (Raycast / Linear / Notion):** Never render `"No records found"` while TanStack Query `isPending` is true—render structural skeletons matching the target layout. When filtered tables genuinely have zero rows, show active query/filter pills with a 1-click Reset button.
5. **Semantic Metadata & Destructive Guardrails (Vercel Geist):** Use `<dl>/<dt>/<dd>` metadata grids for patient identity headers and AI model cards, fixed-width loading states on submit buttons, and explicit `AlertDialog` confirmations for cancellations, payments, and clinical alert resolutions.
6. **Motion Restraint (Framer):** Limit interactive UI transitions to `100–300ms` snappy springs/easings; never apply decorative motion to clinical tables or critical alert banners.
7. **Patterns Explicitly Avoided:** Linear's dark-only low-contrast metadata (`<4.5:1`), negative letter-spacing on Indic text (`hi`/`bn`), and Notion's hover-only action buttons that hide controls on tablets/touchscreens.
