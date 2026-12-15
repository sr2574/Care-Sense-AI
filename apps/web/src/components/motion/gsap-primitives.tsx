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

  React.useEffect(() => {
    const container = scopeRef.current;
    if (!container || typeof IntersectionObserver === "undefined") return;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;

    const items = Array.from(
      container.querySelectorAll<HTMLElement>(".gsap-reveal-item")
    );
    if (items.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        observer.disconnect();
        gsap.fromTo(
          items,
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.4,
            stagger: 0.05,
            ease: "power2.out",
            clearProps: "transform,opacity",
          }
        );
      },
      { threshold: 0.08, rootMargin: "0px 0px -40px 0px" }
    );
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={scopeRef} className={className}>
      {children}
    </div>
  );
}
