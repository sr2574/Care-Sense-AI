"use client";

import * as React from "react";

import { gsap, useGSAP } from "@/lib/gsap";
import { cn } from "@/lib/utils";

interface AnimatedCounterProps {
  value: number;
  prefix?: string;
  suffix?: string;
  decimals?: number;
  className?: string;
}

/**
 * GSAP proxy-tween numeric counter writing directly to `textContent`
 * to prevent React re-renders and honor `prefers-reduced-motion`.
 */
export function AnimatedCounter({
  value,
  prefix = "",
  suffix = "",
  decimals = 0,
  className,
}: AnimatedCounterProps) {
  const numRef = React.useRef<HTMLSpanElement | null>(null);
  const formattedTarget = React.useMemo(() => {
    const fixed =
      decimals > 0
        ? value.toFixed(decimals)
        : Math.round(value).toLocaleString("en-IN");
    return `${prefix}${fixed}${suffix}`;
  }, [value, prefix, suffix, decimals]);

  useGSAP(
    () => {
      const el = numRef.current;
      if (!el) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: reduce)", () => {
        el.textContent = formattedTarget;
      });
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        const proxy = { val: 0 };
        gsap.to(proxy, {
          val: value,
          duration: 0.75,
          ease: "power2.out",
          snap: decimals > 0 ? { val: Math.pow(10, -decimals) } : { val: 1 },
          scrollTrigger: {
            trigger: el,
            start: "top 92%",
            once: true,
          },
          onUpdate: () => {
            const current =
              decimals > 0
                ? proxy.val.toFixed(decimals)
                : Math.round(proxy.val).toLocaleString("en-IN");
            el.textContent = `${prefix}${current}${suffix}`;
          },
        });
      });
    },
    { dependencies: [value, formattedTarget], revertOnUpdate: true }
  );

  return (
    <span className={cn("tabular-nums", className)}>
      <span className="sr-only">{formattedTarget}</span>
      <span ref={numRef} aria-hidden="true" suppressHydrationWarning>
        {formattedTarget}
      </span>
    </span>
  );
}

/**
 * GSAP ScrollTrigger staggered entrance container.
 * Uses `gsap.matchMedia()` so reduced-motion users receive immediate full visibility.
 */
export function GsapScrollReveal({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const scopeRef = React.useRef<HTMLDivElement | null>(null);

  useGSAP(
    () => {
      const container = scopeRef.current;
      if (!container) return;
      const items = container.querySelectorAll(".gsap-reveal-item");
      if (items.length === 0) return;

      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from(items, {
          y: 18,
          opacity: 0,
          duration: 0.55,
          stagger: 0.08,
          ease: "power2.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: container,
            start: "top 88%",
            once: true,
          },
        });
      });
    },
    { scope: scopeRef }
  );

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}
