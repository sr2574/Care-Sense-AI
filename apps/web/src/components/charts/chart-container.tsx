"use client";

import * as React from "react";
import { BarChart3, Table2 } from "lucide-react";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
] as const;

export interface ChartTableColumn {
  key: string;
  label: string;
}

interface ChartContainerProps {
  title: string;
  subtitle?: string;
  ariaLabel: string;
  tableColumns: ChartTableColumn[];
  tableRows: Array<Record<string, string | number | null | undefined>>;
  emptyMessage?: string;
  chartHeightClass?: string;
  tableToggleLabels?: {
    showTable: string;
    showChart: string;
  };
  className?: string;
  children: React.ReactNode;
}

export function ChartContainer({
  title,
  subtitle,
  ariaLabel,
  tableColumns,
  tableRows,
  emptyMessage = "No chart data available yet.",
  chartHeightClass = "h-64",
  tableToggleLabels = {
    showTable: "View data table",
    showChart: "View chart",
  },
  className,
  children,
}: ChartContainerProps) {
  const [showTable, setShowTable] = React.useState(false);

  return (
    <section
      className={cn("rounded-lg border bg-card p-4 text-card-foreground", className)}
      aria-label={title}
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold">{title}</h3>
          {subtitle && (
            <p className="text-xs text-muted-foreground">{subtitle}</p>
          )}
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          className="print:hidden min-h-9"
          onClick={() => setShowTable((prev) => !prev)}
          aria-pressed={showTable}
        >
          {showTable ? (
            <>
              <BarChart3 className="size-3.5" aria-hidden="true" />
              <span>{tableToggleLabels.showChart}</span>
            </>
          ) : (
            <>
              <Table2 className="size-3.5" aria-hidden="true" />
              <span>{tableToggleLabels.showTable}</span>
            </>
          )}
        </Button>
      </div>

      {tableRows.length === 0 ? (
        <div className="flex h-40 items-center justify-center rounded-md border border-dashed text-xs text-muted-foreground">
          {emptyMessage}
        </div>
      ) : showTable ? (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full border-collapse text-left text-xs">
            <caption className="sr-only">{ariaLabel}</caption>
            <thead className="border-b bg-muted/50 font-medium text-muted-foreground">
              <tr>
                {tableColumns.map((col) => (
                  <th key={col.key} scope="col" className="px-3 py-2">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y">
              {tableRows.map((row, idx) => (
                <tr key={idx}>
                  {tableColumns.map((col) => (
                    <td key={col.key} className="px-3 py-2 tabular-nums">
                      {row[col.key] ?? "—"}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div role="img" aria-label={ariaLabel} className={cn("w-full", chartHeightClass)}>
          {children}
        </div>
      )}
    </section>
  );
}
