"use client";

import * as React from "react";
import { Dialog as DialogPrimitive } from "@base-ui/react/dialog";
import { X } from "lucide-react";

import { cn } from "@/lib/utils";
import { Button } from "./button";

export function Sheet({ ...props }: DialogPrimitive.Root.Props) {
  return <DialogPrimitive.Root {...props} />;
}

export function SheetContent({
  title,
  description,
  side = "right",
  closeLabel = "Close panel",
  children,
  className,
}: {
  title: string;
  description?: string;
  side?: "left" | "right";
  closeLabel?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const sideClasses =
    side === "left"
      ? "left-0 border-r max-w-xs data-[ending-style]:-translate-x-full data-[starting-style]:-translate-x-full"
      : "right-0 border-l max-w-xl data-[ending-style]:translate-x-full data-[starting-style]:translate-x-full";

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Backdrop className="fixed inset-0 z-50 bg-black/40 transition-opacity data-[ending-style]:opacity-0 data-[starting-style]:opacity-0" />
      <DialogPrimitive.Popup
        className={cn(
          "fixed inset-y-0 z-50 flex w-full flex-col bg-card p-6 text-card-foreground shadow-xl transition-transform duration-200",
          sideClasses,
          className
        )}
      >
        <div className="flex items-start justify-between gap-3 border-b pb-4">
          <div>
            <DialogPrimitive.Title className="text-lg font-semibold">
              {title}
            </DialogPrimitive.Title>
            {description && (
              <DialogPrimitive.Description className="mt-1 text-xs text-muted-foreground">
                {description}
              </DialogPrimitive.Description>
            )}
          </div>
          <DialogPrimitive.Close
            render={
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={closeLabel}
              />
            }
          >
            <X className="size-4" aria-hidden="true" />
          </DialogPrimitive.Close>
        </div>
        <div className="mt-4 flex-1 overflow-y-auto">{children}</div>
      </DialogPrimitive.Popup>
    </DialogPrimitive.Portal>
  );
}
