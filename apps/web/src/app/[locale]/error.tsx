"use client";

import { AlertCircle, RefreshCw } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function LocaleError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="mx-auto my-12 flex max-w-lg flex-col items-start gap-4 rounded-lg border border-destructive/40 bg-card p-6 text-card-foreground"
    >
      <div className="flex items-center gap-2 text-destructive">
        <AlertCircle className="size-5" aria-hidden="true" />
        <h1 className="text-lg font-semibold">Workspace failed to load</h1>
      </div>
      <p className="text-sm text-muted-foreground">
        {error.message || "An unexpected error occurred while rendering this clinical view."}
      </p>
      <Button type="button" onClick={reset}>
        <RefreshCw className="size-4" aria-hidden="true" />
        <span>Try again</span>
      </Button>
    </div>
  );
}
