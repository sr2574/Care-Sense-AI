"use client";

import * as React from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";

interface QueryStateViewProps {
  isLoading: boolean;
  isError?: boolean;
  error?: unknown;
  errorMessage?: string;
  onRetry?: () => void;
  isEmpty?: boolean;
  emptyMessage?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyAction?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Anti-flicker query wrapper: renders skeleton footprint while fetching
 * so empty states never flash prematurely before initial data resolves.
 */
export function QueryStateView({
  isLoading,
  isError = false,
  error,
  errorMessage,
  onRetry,
  isEmpty = false,
  emptyMessage,
  emptyTitle,
  emptyDescription,
  emptyAction,
  children,
}: QueryStateViewProps) {
  const resolvedError =
    errorMessage ??
    (error instanceof Error && error.message
      ? error.message
      : "Unable to load data right now.");
  const resolvedEmptyTitle = emptyTitle ?? emptyMessage ?? "No records available";
  if (isLoading) {
    return (
      <div aria-busy="true" aria-label="Loading content" className="space-y-2.5 py-2">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-10 w-4/5" />
      </div>
    );
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4 text-sm"
      >
        <div className="flex items-center gap-2 text-destructive">
          <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
          <span>{resolvedError}</span>
        </div>
        {onRetry && (
          <Button type="button" size="sm" variant="outline" onClick={onRetry}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            <span>Retry</span>
          </Button>
        )}
      </div>
    );
  }

  if (isEmpty) {
    return (
      <div className="flex flex-col items-center justify-center rounded-lg border border-dashed p-6 text-center">
        <p className="text-sm font-medium">{resolvedEmptyTitle}</p>
        {emptyDescription && (
          <p className="mt-1 max-w-md text-xs text-muted-foreground">
            {emptyDescription}
          </p>
        )}
        {emptyAction && <div className="mt-3">{emptyAction}</div>}
      </div>
    );
  }

  return <>{children}</>;
}
