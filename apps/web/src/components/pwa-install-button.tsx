"use client";

import { Check, Download } from "lucide-react";

import { useToast } from "@/components/ui/toast";
import { usePwaInstall } from "@/lib/pwa-install";
import { cn } from "@/lib/utils";

export function PwaInstallButton({
  variant = "navbar",
  className,
}: {
  variant?: "navbar" | "footer";
  className?: string;
}) {
  const { pushToast } = useToast();
  const { installed, canPrompt, triggerInstall } = usePwaInstall();

  const handleInstall = async () => {
    if (installed) {
      pushToast({
        title: "CARE-SENSE AI is installed",
        description: "You can launch it directly from your home screen or app drawer.",
        tone: "success",
      });
      return;
    }

    if (canPrompt) {
      await triggerInstall();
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
