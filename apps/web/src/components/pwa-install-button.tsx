"use client";

import * as React from "react";
import { Check, Download } from "lucide-react";

import { useToast } from "@/components/ui/toast";
import { cn } from "@/lib/utils";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

function subscribeStandalone(callback: () => void) {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(display-mode: standalone)");
  mq.addEventListener("change", callback);
  window.addEventListener("appinstalled", callback);
  return () => {
    mq.removeEventListener("change", callback);
    window.removeEventListener("appinstalled", callback);
  };
}

function getStandaloneSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)").matches ||
    (window.navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function PwaInstallButton({
  variant = "navbar",
  className,
}: {
  variant?: "navbar" | "footer";
  className?: string;
}) {
  const { pushToast } = useToast();
  const [deferredPrompt, setDeferredPrompt] =
    React.useState<BeforeInstallPromptEvent | null>(null);
  const [installedOverride, setInstalledOverride] = React.useState(false);
  const standalone = React.useSyncExternalStore(
    subscribeStandalone,
    getStandaloneSnapshot,
    () => false
  );
  const installed = standalone || installedOverride;

  React.useEffect(() => {
    if (typeof window === "undefined") return;

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setDeferredPrompt(null);
      setInstalledOverride(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (installed) {
      pushToast({
        title: "CARE-SENSE AI is installed",
        description: "You can launch it directly from your home screen or app drawer.",
        tone: "success",
      });
      return;
    }

    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setInstalledOverride(true);
      }
      setDeferredPrompt(null);
      return;
    }

    const isIos =
      typeof navigator !== "undefined" &&
      /iPad|iPhone|iPod/.test(navigator.userAgent);
    pushToast({
      title: "Install CARE-SENSE AI App",
      description: isIos
        ? "In Safari, tap the Share button and choose 'Add to Home Screen'."
        : "Open your browser menu (⋮) and select 'Install app' or 'Add to Home screen'.",
      tone: "info",
    });
  };

  if (variant === "footer") {
    return (
      <button
        type="button"
        onClick={handleInstall}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-teal-500/60 hover:text-white",
          className
        )}
      >
        {installed ? (
          <Check className="size-3.5 text-teal-400" aria-hidden="true" />
        ) : (
          <Download className="size-3.5 text-teal-400" aria-hidden="true" />
        )}
        <span>{installed ? "App Installed" : "Install App"}</span>
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={handleInstall}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border border-[#12131a]/15 bg-white/60 px-3 text-[11px] font-medium text-[#374151] transition-colors hover:bg-white hover:text-[#11131a]",
        className
      )}
    >
      {installed ? (
        <Check className="size-3 text-teal-700" aria-hidden="true" />
      ) : (
        <Download className="size-3" aria-hidden="true" />
      )}
      <span>{installed ? "Installed" : "Install"}</span>
    </button>
  );
}
