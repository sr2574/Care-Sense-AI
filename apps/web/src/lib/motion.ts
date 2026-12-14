import type { Transition, Variants } from "motion/react";

export const clinicalEase = [0.22, 1, 0.36, 1] as const;

export const clinicalTransitions: Record<string, Transition> = {
  subtle: { duration: 0.28, ease: clinicalEase },
  drawer: { duration: 0.24, ease: clinicalEase },
};

export const pageEnterVariants: Variants = {
  initial: { opacity: 0, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.28, ease: clinicalEase },
  },
};
