"use client";

import * as React from "react";
import { FileDown, Loader2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { useToast } from "@/components/ui/toast";
import type { ExportResult } from "@/features/reports/pdf-exporters";

export interface PdfExportButtonProps
  extends Omit<React.ComponentProps<typeof Button>, "onClick" | "type"> {
  label?: string;
  onExport: () => Promise<ExportResult>;
}

export function PdfExportButton({
  label = "Export PDF",
  onExport,
  disabled,
  size = "sm",
  variant = "outline",
  ...rest
}: PdfExportButtonProps) {
  const [exporting, setExporting] = React.useState(false);
  const { pushToast } = useToast();

  async function handleClick() {
    if (exporting) return;
    setExporting(true);
    try {
      const result = await onExport();
      pushToast({
        tone: "success",
        title: "PDF Report Exported",
        description: `Reg. No: ${result.regNo} · ${result.filename}`,
      });
    } catch (err) {
      pushToast({
        tone: "error",
        title: "PDF export failed",
        description:
          err instanceof Error ? err.message : "Unable to generate PDF report.",
      });
    } finally {
      setExporting(false);
    }
  }

  return (
    <Button
      type="button"
      size={size}
      variant={variant}
      disabled={disabled || exporting}
      onClick={handleClick}
      {...rest}
    >
      {exporting ? (
        <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
      ) : (
        <FileDown className="size-3.5" aria-hidden="true" />
      )}
      <span>{exporting ? "Generating PDF..." : label}</span>
    </Button>
  );
}
