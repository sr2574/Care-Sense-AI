"use client";

import * as React from "react";

import { initPwaInstallListeners } from "@/lib/pwa-install";

export function PwaRegister() {
  React.useEffect(() => {
    if (typeof window === "undefined" || process.env.NODE_ENV === "test") {
      return;
    }

    initPwaInstallListeners();

    if (!("serviceWorker" in navigator)) {
      return;
    }

    navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((reg) => {
        reg.update().catch(() => undefined);
      })
      .catch(() => {
        // Non-blocking: app continues normally if SW registration fails.
      });
  }, []);

  return null;
}
