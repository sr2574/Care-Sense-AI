"use client";

import * as React from "react";
import { Download } from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { CHART_COLORS, ChartContainer } from "@/components/charts/chart-container";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { type AnalyticsOverviewResponse } from "@/features/platform/api";

interface AnalyticsSuiteProps {
  analytics: AnalyticsOverviewResponse | undefined;
}

export function AnalyticsSuite({ analytics }: AnalyticsSuiteProps) {
  const counts = analytics?.counts;
  const demographics = analytics?.demographics;
  const deptRows = analytics?.department_breakdown ?? [];
  const diseaseRows = analytics?.disease_distribution ?? [];
  const monthlyRows = analytics?.monthly_registrations ?? [];
  const imaging = analytics?.imaging_analytics;
  const recovery = analytics?.recovery_analytics;

  const operationalData = counts
    ? [
        { metric: "Patients", value: counts.patients },
        { metric: "Doctors", value: counts.doctors },
        { metric: "Admissions", value: counts.active_admissions },
        { metric: "Occupied Beds", value: counts.occupied_beds },
        { metric: "Recovery", value: counts.active_recovery_programmes },
        { metric: "Open Alerts", value: counts.open_clinical_alerts },
      ]
    : [];

  const sexData = demographics?.sex_breakdown ?? [];
  const ageData = demographics?.age_groups ?? [];
  const apptData = analytics
    ? [
        { stage: "Scheduled", count: analytics.appointment_breakdown.scheduled },
        { stage: "Completed", count: analytics.appointment_breakdown.completed ?? 0 },
        { stage: "Cancelled", count: analytics.appointment_breakdown.cancelled },
      ]
    : [];

  function exportAnalyticsJson() {
    if (!analytics) return;
    const blob = new Blob([JSON.stringify(analytics, null, 2)], {
      type: "application/json;charset=utf-8;",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caresense-analytics-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">
            Real-Time Database Clinical &amp; Operational Analytics
          </h2>
          <p className="text-xs text-muted-foreground">
            Every series below is computed directly from PostgreSQL/SQLite hospital records (labeled Synthetic Demo where seeded).
          </p>
        </div>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={!analytics}
          onClick={exportAnalyticsJson}
        >
          <Download className="size-3.5" aria-hidden="true" />
          <span>Export Analytics JSON</span>
        </Button>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* 1. Line Chart — Monthly Patient Registrations */}
        <ChartContainer
          title="Monthly Patient Registrations"
          subtitle="Unique MRNs registered over time"
          ariaLabel="Line chart of monthly patient registrations"
          emptyMessage="Analytics will appear once patient records exist."
          tableColumns={[
            { key: "month", label: "Month" },
            { key: "count", label: "Patients Registered" },
          ]}
          tableRows={monthlyRows}
        >
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlyRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="month" fontSize={12} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Line
                type="monotone"
                dataKey="count"
                name="Registrations"
                stroke={CHART_COLORS[0]}
                strokeWidth={2.2}
                dot={{ r: 4 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </ChartContainer>

        {/* 2. Area Chart — Appointment Activity */}
        <ChartContainer
          title="Appointment Pipeline Breakdown"
          subtitle="Scheduled, completed, and cancelled hospital slots"
          ariaLabel="Area chart of appointment statuses"
          emptyMessage="No appointments scheduled yet."
          tableColumns={[
            { key: "stage", label: "Status" },
            { key: "count", label: "Appointments" },
          ]}
          tableRows={apptData}
        >
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={apptData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="stage" fontSize={12} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Area
                type="monotone"
                dataKey="count"
                name="Appointments"
                stroke={CHART_COLORS[1]}
                fill={CHART_COLORS[1]}
                fillOpacity={0.2}
              />
            </AreaChart>
          </ResponsiveContainer>
        </ChartContainer>

        {/* 3. Bar Chart — Department-Wise Workload */}
        <ChartContainer
          title="Department Clinical Activity"
          subtitle="Assigned doctors, appointments, and admissions per department"
          ariaLabel="Bar chart comparing doctors and appointments by department"
          emptyMessage="No departments configured yet."
          tableColumns={[
            { key: "department", label: "Department" },
            { key: "doctors", label: "Doctors" },
            { key: "appointments", label: "Appointments" },
            { key: "admissions", label: "Admissions" },
          ]}
          tableRows={deptRows}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={deptRows}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="code" fontSize={12} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="doctors" name="Doctors" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
              <Bar dataKey="appointments" name="Appointments" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
              <Bar dataKey="admissions" name="Admissions" fill={CHART_COLORS[3]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        {/* 4. Horizontal Bar Chart — Age Group Distribution */}
        <ChartContainer
          title="Patient Age Group Distribution"
          subtitle="Demographic age bands computed from patient date of birth"
          ariaLabel="Horizontal bar chart of patient age brackets"
          emptyMessage="No patient demographic dates recorded."
          tableColumns={[
            { key: "group", label: "Age Group" },
            { key: "count", label: "Patients" },
          ]}
          tableRows={ageData}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={ageData} layout="vertical">
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis type="number" allowDecimals={false} fontSize={12} />
              <YAxis type="category" dataKey="group" fontSize={12} width={60} />
              <Tooltip />
              <Bar dataKey="count" name="Patients" fill={CHART_COLORS[0]} radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>

        {/* 5. Donut Chart — Gender / Sex Distribution */}
        <ChartContainer
          title="Patient Sex Distribution"
          subtitle="Legitimately recorded demographic breakdown"
          ariaLabel="Donut chart of patient demographic sex distribution"
          emptyMessage="No demographic records available."
          tableColumns={[
            { key: "sex", label: "Recorded Sex" },
            { key: "count", label: "Patients" },
          ]}
          tableRows={sexData}
        >
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={sexData}
                dataKey="count"
                nameKey="sex"
                innerRadius={52}
                outerRadius={84}
                paddingAngle={3}
              >
                {sexData.map((entry, idx) => (
                  <Cell
                    key={entry.sex}
                    fill={CHART_COLORS[idx % CHART_COLORS.length]}
                  />
                ))}
              </Pie>
              <Tooltip />
            </PieChart>
          </ResponsiveContainer>
        </ChartContainer>

        {/* 6. Disease / ICD-10 Distribution & Operational Summary */}
        <ChartContainer
          title="Hospital Operational Capacity"
          subtitle="Core hospital metrics across patients, doctors, beds, and recovery"
          ariaLabel="Hospital operational capacity bar chart"
          emptyMessage="No hospital metrics recorded yet."
          tableColumns={[
            { key: "metric", label: "Metric" },
            { key: "value", label: "Count" },
          ]}
          tableRows={operationalData}
        >
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={operationalData}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="metric" fontSize={11} />
              <YAxis allowDecimals={false} fontSize={12} />
              <Tooltip />
              <Bar dataKey="value" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </ChartContainer>
      </div>

      {/* Real Clinical Intelligence: Disease ICD-10, Brain MRI Scans & Recovery Adherence */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Diagnosis / ICD-10 Distribution</CardTitle>
            <CardDescription>Top documented clinical diagnoses</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {diseaseRows.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-muted-foreground">
                No coded ICD-10 diagnoses recorded yet.
              </p>
            ) : (
              diseaseRows.map((dx) => (
                <div
                  key={dx.code}
                  className="flex items-center justify-between gap-2 rounded border px-2.5 py-2"
                >
                  <div>
                    <span className="font-mono font-semibold">{dx.code}</span>{" "}
                    <span className="text-muted-foreground">— {dx.description}</span>
                  </div>
                  <StatusPill tone="info" label={String(dx.count)} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Brain Tumor MRI Lab Analytics</CardTitle>
            <CardDescription>Real uploaded studies &amp; inference status counts</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            <div className="flex items-center justify-between rounded border px-2.5 py-2 tabular-nums">
              <span>Uploaded MRI Studies</span>
              <strong>{imaging?.total_studies ?? 0}</strong>
            </div>
            <div className="flex items-center justify-between rounded border px-2.5 py-2 tabular-nums">
              <span>Clinician Reviewed / Released</span>
              <strong>
                {imaging?.reviewed_count ?? 0} / {imaging?.released_count ?? 0}
              </strong>
            </div>
            {(imaging?.jobs_by_status.length ?? 0) === 0 ? (
              <p className="rounded-md border border-dashed p-2.5 text-muted-foreground">
                No inference jobs executed yet. Model inference awaits verified weights.
              </p>
            ) : (
              imaging?.jobs_by_status.map((j) => (
                <div
                  key={j.status}
                  className="flex items-center justify-between rounded border px-2.5 py-1.5 tabular-nums"
                >
                  <span>Job status: {j.status}</span>
                  <StatusPill tone="warning" label={String(j.count)} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-sm">Post-Op Recovery Adherence</CardTitle>
            <CardDescription>Medication compliance, pain average &amp; daily tasks</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs tabular-nums">
            <div className="flex items-center justify-between rounded border px-2.5 py-2">
              <span>Total Check-Ins Recorded</span>
              <strong>{recovery?.total_checkins ?? 0}</strong>
            </div>
            <div className="flex items-center justify-between rounded border px-2.5 py-2">
              <span>Medication Adherence</span>
              <strong>
                {recovery?.medication_adherence_percent != null
                  ? `${recovery.medication_adherence_percent}%`
                  : "No check-ins"}
              </strong>
            </div>
            <div className="flex items-center justify-between rounded border px-2.5 py-2">
              <span>Average Reported Pain</span>
              <strong>
                {recovery?.avg_pain_score != null
                  ? `${recovery.avg_pain_score} / 10`
                  : "Not recorded"}
              </strong>
            </div>
            <div className="flex items-center justify-between rounded border px-2.5 py-2">
              <span>Daily Care Task Completion</span>
              <strong>
                {recovery?.care_task_completion_percent != null
                  ? `${recovery.care_task_completion_percent}%`
                  : "No tasks"}
              </strong>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
