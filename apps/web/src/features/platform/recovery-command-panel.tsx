"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { CHART_COLORS, ChartContainer } from "@/components/charts/chart-container";
import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { QueryStateView } from "@/components/shared/query-state";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { type PatientRecord } from "@/features/hms/api";
import { exportRecoveryReportPdf } from "@/features/reports/pdf-exporters";
import { queryKeys } from "@/lib/query-keys";
import { platformApi } from "./api";

export function RecoveryCommandPanel({
  patientId,
  patient = null,
  allergies = [],
  onSelectPatient,
}: {
  patientId: string;
  patient?: PatientRecord | null;
  allergies?: { id: string; allergen: string; severity: string; reaction: string }[];
  onSelectPatient?: (patientId: string) => void;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();
  const [noteByAlert, setNoteByAlert] = React.useState<Record<string, string>>({});

  const cmdQuery = useQuery({
    queryKey: queryKeys.platform("doctor").doctorCommand(),
    queryFn: ({ signal }) => platformApi.getDoctorCommandCentre(signal),
  });
  const rulesQuery = useQuery({
    queryKey: queryKeys.platform("doctor").rules(),
    queryFn: ({ signal }) => platformApi.listRules("doctor", signal),
  });
  const timelineQuery = useQuery({
    queryKey: queryKeys.platform("doctor").timeline(patientId),
    queryFn: ({ signal }) => platformApi.getTimeline(patientId, "doctor", signal),
    enabled: Boolean(patientId),
  });

  const alertMutation = useMutation({
    mutationFn: ({
      id,
      action,
      notes,
    }: {
      id: string;
      action: "acknowledge" | "escalate" | "resolve";
      notes: string;
    }) => platformApi.actOnAlert(id, action, notes),
    onSuccess: (res) => {
      pushToast({
        tone: "success",
        title: "Clinical alert updated",
        description: `Status updated to "${res.status}".`,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").doctorCommand(),
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("doctor").timeline(patientId),
      });
    },
    onError: () => {
      pushToast({
        tone: "error",
        title: "Failed to update alert",
        description: "Verify clinician role permissions and try again.",
      });
    },
  });

  const cmd = cmdQuery.data;
  const chartData = [...(timelineQuery.data?.checkins ?? [])]
    .reverse()
    .map((ci) => ({
      date: new Date(ci.measured_at).toLocaleDateString(),
      pain: ci.pain_score,
      fatigue: ci.fatigue_score,
      temp: ci.vitals.temperature_c ?? null,
    }));

  const severityTone = (severity: string) =>
    severity === "critical" || severity === "high" ? "critical" : "warning";

  return (
    <Card id="recovery">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Post-Operative Recovery Command Centre</CardTitle>
            <CardDescription>
              Clinician-configured rules engine alerts, missed check-ins, and vital trends.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {cmd && (
              <>
                <StatusPill tone="info" label={`${cmd.active_programmes} Active`} />
                <StatusPill
                  tone={cmd.missed_checkins_count > 0 ? "warning" : "stable"}
                  label={`${cmd.missed_checkins_count} Missed Check-ins`}
                />
                <StatusPill
                  tone={cmd.open_alerts_count > 0 ? "critical" : "stable"}
                  label={`${cmd.open_alerts_count} Open Alerts`}
                />
              </>
            )}
            <PdfExportButton
              label="Export Recovery PDF"
              disabled={!cmd && !timelineQuery.data}
              onExport={async () => {
                const programmes = await platformApi
                  .listProgrammes("doctor")
                  .then((all) =>
                    patientId ? all.filter((p) => p.patient_id === patientId) : all
                  )
                  .catch(() => []);
                return exportRecoveryReportPdf({
                  patient,
                  allergies,
                  timeline: timelineQuery.data ?? null,
                  programmes,
                  commandCohort: cmd ?? null,
                  portalLabel: "Doctor Recovery Command Centre",
                });
              }}
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <QueryStateView
          isLoading={cmdQuery.isPending}
          isError={cmdQuery.isError}
          error={cmdQuery.error}
          isEmpty={false}
          onRetry={() => cmdQuery.refetch()}
        >
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Enrolled Recovery Patients ({cmd?.patients.length ?? 0})
              </h3>
              {(cmd?.patients ?? []).length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  No patients enrolled in recovery monitoring yet.
                </p>
              ) : (
                (cmd?.patients ?? []).map((pt) => {
                  const isActive = pt.patient_id === patientId;
                  return (
                    <div
                      key={pt.programme_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-xs"
                    >
                      <div>
                        <p className="font-medium">
                          {pt.patient_name} ({pt.mrn})
                        </p>
                        <p className="text-muted-foreground">{pt.protocol_name}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <StatusPill
                          tone={pt.checkin_status === "on_track" ? "stable" : "warning"}
                          label={
                            pt.checkin_status === "on_track"
                              ? "On Track"
                              : "Review / Missed"
                          }
                        />
                        {onSelectPatient && (
                          <Button
                            type="button"
                            size="sm"
                            variant={isActive ? "secondary" : "outline"}
                            onClick={() => onSelectPatient(pt.patient_id)}
                          >
                            {isActive ? "Inspecting" : "Inspect"}
                          </Button>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                Clinical Alerts Queue ({cmd?.alerts.length ?? 0})
              </h3>
              {(cmd?.alerts ?? []).length === 0 ? (
                <p className="rounded-md border border-dashed p-3 text-xs text-muted-foreground">
                  No clinical alerts raised.
                </p>
              ) : (
                (cmd?.alerts ?? []).slice(0, 8).map((al) => (
                  <div key={al.id} className="space-y-2 rounded-md border p-3 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold">{al.patient_name}</span>
                      <div className="flex items-center gap-1.5">
                        <StatusPill
                          tone={severityTone(al.severity)}
                          label={`${al.severity.toUpperCase()} · ${al.status}`}
                        />
                        {onSelectPatient && (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() => onSelectPatient(al.patient_id)}
                          >
                            Open EMR
                          </Button>
                        )}
                      </div>
                    </div>
                    <p className="text-muted-foreground">{al.trigger_summary}</p>
                    {al.status !== "resolved" && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Input
                          aria-label={`Review notes for ${al.patient_name} alert`}
                          placeholder="Clinician note (optional)"
                          className="h-8 flex-1 text-xs"
                          value={noteByAlert[al.id] ?? ""}
                          onChange={(e) =>
                            setNoteByAlert((prev) => ({
                              ...prev,
                              [al.id]: e.target.value,
                            }))
                          }
                        />
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          disabled={alertMutation.isPending}
                          onClick={() =>
                            alertMutation.mutate({
                              id: al.id,
                              action: "acknowledge",
                              notes:
                                noteByAlert[al.id]?.trim() ||
                                "Clinician acknowledged alert from Recovery Command Centre.",
                            })
                          }
                        >
                          Acknowledge
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="destructive"
                          disabled={alertMutation.isPending}
                          onClick={() =>
                            alertMutation.mutate({
                              id: al.id,
                              action: "escalate",
                              notes:
                                noteByAlert[al.id]?.trim() ||
                                "Escalated for urgent specialist follow-up.",
                            })
                          }
                        >
                          Escalate
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          disabled={alertMutation.isPending}
                          onClick={() =>
                            alertMutation.mutate({
                              id: al.id,
                              action: "resolve",
                              notes:
                                noteByAlert[al.id]?.trim() ||
                                "Alert reviewed and resolved by clinician.",
                            })
                          }
                        >
                          Resolve
                        </Button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </QueryStateView>

        <ChartContainer
          title="Selected Patient Recovery Trend"
          subtitle="Clinician view of pain, fatigue, and recorded temperature."
          ariaLabel="Selected patient pain, fatigue, and temperature trend chart"
          emptyMessage="No patient check-in telemetry recorded for this patient yet."
          tableColumns={[
            { key: "date", label: "Date" },
            { key: "pain", label: "Pain (0-10)" },
            { key: "fatigue", label: "Fatigue (0-10)" },
            { key: "temp", label: "Temperature (°C)" },
          ]}
          tableRows={chartData}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="date" fontSize={12} />
              <YAxis domain={[0, 10]} allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="pain"
                name="Pain (0-10)"
                stroke={CHART_COLORS[0]}
                strokeWidth={2}
              />
              <Line
                type="monotone"
                dataKey="fatigue"
                name="Fatigue (0-10)"
                stroke={CHART_COLORS[1]}
                strokeWidth={2}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartContainer>

        <div className="rounded-md border p-3.5 text-xs">
          <p className="font-semibold">
            Active Clinical Rules ({(rulesQuery.data ?? []).length})
          </p>
          <ul className="mt-1.5 grid gap-1.5 text-muted-foreground sm:grid-cols-2">
            {(rulesQuery.data ?? []).map((r) => (
              <li key={r.id} className="rounded border bg-muted/20 px-2.5 py-1.5">
                <span className="font-medium text-foreground">{r.name}:</span>{" "}
                <code>{r.metric_key}</code> {r.operator} {r.threshold_value} ({r.severity})
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
}
