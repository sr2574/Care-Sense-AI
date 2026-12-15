"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Printer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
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
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import {
  type PatientEmrResponse,
  type PatientRecord,
} from "@/features/hms/api";
import {
  exportCarePlanReportPdf,
  exportRecoveryReportPdf,
} from "@/features/reports/pdf-exporters";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";
import { platformApi } from "./api";

const SCORE_SCALE = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10] as const;

export function PatientRecoveryPanel({
  patientId,
  patient = null,
  prescriptions = [],
  mode = "all",
}: {
  patientId: string;
  patient?: PatientRecord | null;
  prescriptions?: PatientEmrResponse["prescriptions"];
  mode?: "all" | "recovery" | "care-plan";
}) {
  const showRecovery = mode === "all" || mode === "recovery";
  const showCarePlan = mode === "all" || mode === "care-plan";
  const locale = useLocale();
  const tRec = useTranslations("recovery");
  const tCare = useTranslations("patientPortal");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  // Never pre-populate false-normal clinical telemetry defaults
  const [selectedProgrammeId, setSelectedProgrammeId] = React.useState("");
  const [pain, setPain] = React.useState<number | null>(null);
  const [fatigue, setFatigue] = React.useState<number | null>(null);
  const [woundStatus, setWoundStatus] = React.useState("clean_dry");
  const [temp, setTemp] = React.useState("");
  const [spo2, setSpo2] = React.useState("");
  const [heartRate, setHeartRate] = React.useState("");
  const [medTaken, setMedTaken] = React.useState(true);
  const [notes, setNotes] = React.useState("");
  const [validationError, setValidationError] = React.useState<string | null>(null);

  const progsQuery = useQuery({
    queryKey: queryKeys.platform("patient").programmes(),
    queryFn: ({ signal }) => platformApi.listProgrammes("patient", signal),
  });
  const plansQuery = useQuery({
    queryKey: queryKeys.platform("patient").carePlans(patientId),
    queryFn: ({ signal }) => platformApi.getCarePlans(patientId, "patient", signal),
    enabled: Boolean(patientId),
  });
  const timelineQuery = useQuery({
    queryKey: queryKeys.platform("patient").timeline(patientId),
    queryFn: ({ signal }) => platformApi.getTimeline(patientId, "patient", signal),
    enabled: Boolean(patientId),
  });

  const programmes = progsQuery.data ?? [];
  const activeProg =
    programmes.find((p) => p.id === selectedProgrammeId) ?? programmes[0];

  const checkinMutation = useMutation({
    mutationFn: () => {
      if (!activeProg) throw new Error("No active recovery programme.");
      if (pain === null) {
        throw new Error(tRec("validationPainRequired"));
      }
      return platformApi.submitCheckIn({
        programme_id: activeProg.id,
        pain_score: pain,
        fatigue_score: fatigue ?? pain,
        temperature_c: temp.trim() ? Number(temp) : undefined,
        spo2_percent: spo2.trim() ? Number(spo2) : undefined,
        heart_rate_bpm: heartRate.trim() ? Number(heartRate) : undefined,
        medication_taken: medTaken,
        wound_status: woundStatus,
        notes: notes.trim() || undefined,
      });
    },
    onSuccess: (res) => {
      setValidationError(null);
      setPain(null);
      setFatigue(null);
      setTemp("");
      setSpo2("");
      setHeartRate("");
      setNotes("");
      const desc =
        res.alerts_triggered > 0
          ? `${tRec("savedSuccess")} ${res.alerts_triggered} ${tRec("alertsTriggered")}`
          : tRec("savedSuccess");
      pushToast({
        tone: res.alerts_triggered > 0 ? "info" : "success",
        title: tRec("title"),
        description: desc,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("patient").timeline(patientId),
      });
    },
    onError: (err) => {
      const msg = err instanceof Error ? err.message : "Failed to save check-in.";
      setValidationError(msg);
      pushToast({ tone: "error", title: tRec("title"), description: msg });
    },
  });

  const taskMutation = useMutation({
    mutationFn: platformApi.toggleCareTask,
    onSuccess: () => {
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("patient").carePlans(patientId),
      });
    },
  });

  const plans = plansQuery.data ?? [];
  const checkins = timelineQuery.data?.checkins ?? [];
  const chartData = [...checkins].reverse().map((ci) => ({
    date: new Date(ci.measured_at).toLocaleDateString(),
    pain: ci.pain_score,
    fatigue: ci.fatigue_score,
    temp: ci.vitals.temperature_c ?? "—",
    spo2: ci.vitals.spo2_percent ?? "—",
  }));

  return (
    <div id="recovery" className="space-y-6">
      <div className={cn("grid gap-6", showRecovery && showCarePlan && "md:grid-cols-2")}>
        {showRecovery && (
          <Card>
          <CardHeader>
            <CardTitle>{tRec("title")}</CardTitle>
            <CardDescription>
              {activeProg
                ? `${activeProg.protocol_name} — ${activeProg.monitoring_instructions}`
                : tRec("subtitle")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {validationError && (
              <div
                role="alert"
                className="rounded-md border border-destructive/50 bg-red-50 px-3 py-2 text-xs font-medium text-red-900 dark:bg-red-950/60 dark:text-red-200"
              >
                {validationError}
              </div>
            )}

            <form
              className="space-y-4"
              onSubmit={(e) => {
                e.preventDefault();
                if (pain === null) {
                  setValidationError(tRec("validationPainRequired"));
                  return;
                }
                checkinMutation.mutate();
              }}
            >
              {programmes.length > 1 && (
                <div className="space-y-1">
                  <Label htmlFor="pt-prog-select">{tRec("selectProgramme")}</Label>
                  <select
                    id="pt-prog-select"
                    value={activeProg?.id ?? ""}
                    onChange={(e) => setSelectedProgrammeId(e.target.value)}
                    className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                  >
                    {programmes.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.protocol_name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{tRec("painQuestion")}</legend>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
                  {SCORE_SCALE.map((score) => (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={pain === score}
                      onClick={() => {
                        setPain(score);
                        setValidationError(null);
                      }}
                      className={cn(
                        "min-h-11 rounded-md border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        pain === score
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card text-foreground hover:bg-muted"
                      )}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </fieldset>

              <fieldset className="space-y-2">
                <legend className="text-sm font-medium">{tRec("fatigueQuestion")}</legend>
                <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-11">
                  {SCORE_SCALE.map((score) => (
                    <button
                      key={score}
                      type="button"
                      aria-pressed={fatigue === score}
                      onClick={() => setFatigue(score)}
                      className={cn(
                        "min-h-11 rounded-md border text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-ring",
                        fatigue === score
                          ? "border-primary bg-primary text-primary-foreground"
                          : "bg-card text-foreground hover:bg-muted"
                      )}
                    >
                      {score}
                    </button>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-1">
                <Label htmlFor="pt-wound-status">{tRec("woundStatus")}</Label>
                <select
                  id="pt-wound-status"
                  value={woundStatus}
                  onChange={(e) => setWoundStatus(e.target.value)}
                  className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value="clean_dry">{tRec("woundClean")}</option>
                  <option value="mild_redness">{tRec("woundMildRedness")}</option>
                  <option value="swelling">{tRec("woundSwelling")}</option>
                  <option value="drainage">{tRec("woundDrainage")}</option>
                </select>
              </div>

              <div className="grid gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <Label htmlFor="pt-temp">{tRec("temperatureLabel")}</Label>
                  <Input
                    id="pt-temp"
                    type="number"
                    step="0.1"
                    min="34"
                    max="42"
                    placeholder="36.8"
                    value={temp}
                    onChange={(e) => setTemp(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pt-spo2">{tRec("spo2Label")}</Label>
                  <Input
                    id="pt-spo2"
                    type="number"
                    min="60"
                    max="100"
                    placeholder="98"
                    value={spo2}
                    onChange={(e) => setSpo2(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="pt-hr">{tRec("heartRateLabel")}</Label>
                  <Input
                    id="pt-hr"
                    type="number"
                    min="30"
                    max="220"
                    placeholder="76"
                    value={heartRate}
                    onChange={(e) => setHeartRate(e.target.value)}
                  />
                </div>
              </div>

              <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-sm">
                <input
                  type="checkbox"
                  checked={medTaken}
                  onChange={(e) => setMedTaken(e.target.checked)}
                  className="size-5 accent-primary"
                />
                <span>{tRec("medicationTaken")}</span>
              </label>

              <div className="space-y-1">
                <Label htmlFor="pt-notes">{tRec("notesLabel")}</Label>
                <Input
                  id="pt-notes"
                  placeholder={tRec("notesPlaceholder")}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                size="touch"
                className="w-full sm:w-auto"
                disabled={!activeProg || checkinMutation.isPending}
              >
                {checkinMutation.isPending
                  ? tRec("submitting")
                  : tRec("submitCheckIn")}
              </Button>
            </form>
          </CardContent>
        </Card>
        )}

        {showCarePlan && (
        <Card id="care-plan">
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
            <div>
              <CardTitle>{tCare("carePlanTitle")}</CardTitle>
              <CardDescription>{tCare("carePlanSubtitle")}</CardDescription>
            </div>
            <div className="print:hidden flex flex-wrap gap-2">
              <PdfExportButton
                label="Export Care Plan PDF"
                disabled={plans.length === 0 && prescriptions.length === 0}
                onExport={() =>
                  exportCarePlanReportPdf({
                    patient,
                    plans,
                    prescriptions,
                    portalLabel: "Patient Care Portal",
                  })
                }
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => window.print()}
              >
                <Printer className="size-3.5" aria-hidden="true" />
                <span>{tCommon("print")}</span>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <QueryStateView
              isLoading={plansQuery.isPending}
              isError={plansQuery.isError}
              error={plansQuery.error}
              isEmpty={plans.length === 0}
              emptyMessage={tCare("noCarePlan")}
              onRetry={() => plansQuery.refetch()}
            >
              <div className="space-y-4">
                {plans.map((plan) => (
                  <div key={plan.id} className="space-y-3 rounded-md border p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-semibold">{plan.title}</p>
                      <StatusPill
                        tone="info"
                        label={`v${plan.version} · ${plan.status}`}
                      />
                    </div>
                    {plan.details && (
                      <div className="space-y-1 text-muted-foreground">
                        <p>
                          <strong className="text-foreground">{tCare("woundCare")}:</strong>{" "}
                          {plan.details.wound_care}
                        </p>
                        <p>
                          <strong className="text-foreground">{tCare("diet")}:</strong>{" "}
                          {plan.details.diet_instructions}
                        </p>
                        <p>
                          <strong className="text-foreground">{tCare("activity")}:</strong>{" "}
                          {plan.details.activity_restrictions}
                        </p>
                        <p>
                          <strong className="text-foreground">{tCare("rest")}:</strong>{" "}
                          {plan.details.rest_guidance}
                        </p>
                      </div>
                    )}
                    <div className="space-y-2">
                      {plan.tasks.map((task) => {
                        const title =
                          task.title_i18n[locale] ?? task.title_i18n.en;
                        const instr =
                          task.instructions_i18n[locale] ??
                          task.instructions_i18n.en;
                        return (
                          <div
                            key={task.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5"
                          >
                            <div className="space-y-0.5">
                              <p className="text-sm font-medium">{title}</p>
                              <p className="text-muted-foreground">
                                {instr} ({task.schedule_label})
                              </p>
                            </div>
                            <Button
                              type="button"
                              size="touch"
                              variant={
                                task.is_completed_today ? "secondary" : "outline"
                              }
                              onClick={() => taskMutation.mutate(task.id)}
                            >
                              {task.is_completed_today
                                ? tCare("completed")
                                : tCare("markDone")}
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </QueryStateView>

            {mode === "all" && (
            <div>
              <h3 className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
                {tRec("timelineTitle")} ({checkins.length})
              </h3>
              <div className="mt-2 space-y-1.5 text-xs">
                {checkins.length === 0 ? (
                  <p className="text-muted-foreground">{tRec("noCheckIns")}</p>
                ) : (
                  checkins.slice(0, 5).map((ci) => (
                    <div
                      key={ci.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-2 tabular-nums"
                    >
                      <span>
                        {tRec("painMetric")}: {ci.pain_score}/10 · {tRec("fatigueMetric")}:{" "}
                        {ci.fatigue_score}/10 · {tRec("tempMetric")}:{" "}
                        {ci.vitals.temperature_c ?? "—"}°C · {tRec("spo2Metric")}:{" "}
                        {ci.vitals.spo2_percent ?? "—"}%
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(ci.measured_at).toLocaleDateString()}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
            )}
          </CardContent>
        </Card>
        )}
      </div>

      {mode === "recovery" && (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">{tRec("timelineTitle")} ({checkins.length})</CardTitle>
            <PdfExportButton
              label="Export Recovery PDF"
              disabled={!patientId}
              onExport={() =>
                exportRecoveryReportPdf({
                  patient,
                  timeline: timelineQuery.data ?? null,
                  programmes,
                  portalLabel: "Patient Care Portal",
                })
              }
            />
          </CardHeader>
          <CardContent>
            <div className="space-y-1.5 text-xs">
              {checkins.length === 0 ? (
                <p className="text-muted-foreground">{tRec("noCheckIns")}</p>
              ) : (
                checkins.slice(0, 10).map((ci) => (
                  <div
                    key={ci.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-2 tabular-nums"
                  >
                    <span>
                      {tRec("painMetric")}: {ci.pain_score}/10 · {tRec("fatigueMetric")}:{" "}
                      {ci.fatigue_score}/10 · {tRec("tempMetric")}:{" "}
                      {ci.vitals.temperature_c ?? "—"}°C · {tRec("spo2Metric")}:{" "}
                      {ci.vitals.spo2_percent ?? "—"}%
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(ci.measured_at).toLocaleDateString()}
                    </span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {showRecovery && (
      <ChartContainer
        title={tRec("trendTitle")}
        subtitle={tRec("trendSubtitle")}
        ariaLabel={tRec("trendTitle")}
        emptyMessage={tRec("noCheckIns")}
        tableColumns={[
          { key: "date", label: "Date" },
          { key: "pain", label: tRec("painMetric") },
          { key: "fatigue", label: tRec("fatigueMetric") },
          { key: "temp", label: tRec("tempMetric") },
          { key: "spo2", label: tRec("spo2Metric") },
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
              name={tRec("painMetric")}
              stroke={CHART_COLORS[0]}
              strokeWidth={2}
            />
            <Line
              type="monotone"
              dataKey="fatigue"
              name={tRec("fatigueMetric")}
              stroke={CHART_COLORS[1]}
              strokeWidth={2}
            />
          </LineChart>
        </ResponsiveContainer>
      </ChartContainer>
      )}
    </div>
  );
}
