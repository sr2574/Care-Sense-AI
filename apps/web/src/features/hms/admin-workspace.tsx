"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  ClipboardList,
  Download,
  Play,
  ShieldAlert,
  Sparkles,
  UserPlus,
} from "lucide-react";
import { AnalyticsSuite } from "@/components/dashboard/analytics-suite";
import { AnimatedCounter } from "@/components/motion/gsap-primitives";
import { DataTable, type DataTableColumnDef } from "@/components/shared/data-table";
import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { StatusPill } from "@/components/shared/status-pill";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast";
import { platformApi } from "@/features/platform/api";
import {
  exportAnalyticsExecutivePdf,
  exportAuditLogPdf,
  exportAutomationGovernancePdf,
  exportDepartmentsStaffPdf,
  exportWardBedReportPdf,
} from "@/features/reports/pdf-exporters";
import { Link } from "@/i18n/navigation";
import { ApiClientError } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { type AuditLogEntry, hmsApi } from "./api";

export type AdminSection =
  | "overview"
  | "departments"
  | "beds"
  | "automation"
  | "audit";

export function AdminWorkspace({
  section = "overview",
}: {
  section?: AdminSection;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [deptName, setDeptName] = React.useState("");
  const [deptCode, setDeptCode] = React.useState("");
  const [auditFilter, setAuditFilter] = React.useState("");

  const [staffOpen, setStaffOpen] = React.useState(false);
  const [staffName, setStaffName] = React.useState("");
  const [staffEmail, setStaffEmail] = React.useState("");
  const [staffRole, setStaffRole] = React.useState<
    "doctor" | "receptionist" | "admin"
  >("doctor");
  const [staffPassword, setStaffPassword] = React.useState("StaffPass123!");

  const analyticsQuery = useQuery({
    queryKey: queryKeys.platform("admin").analytics(),
    queryFn: ({ signal }) => platformApi.getAnalyticsOverview(signal),
    enabled: section === "overview",
  });
  const departmentsQuery = useQuery({
    queryKey: queryKeys.hms("admin").departments(),
    queryFn: ({ signal }) => hmsApi.listDepartments("admin", signal),
    enabled: section === "departments",
  });
  const doctorsQuery = useQuery({
    queryKey: queryKeys.hms("admin").doctors(),
    queryFn: ({ signal }) => hmsApi.listDoctors("admin", signal),
    enabled: section === "departments",
  });
  const usersQuery = useQuery({
    queryKey: queryKeys.hms("admin").users(),
    queryFn: ({ signal }) => hmsApi.listUsers(signal),
    enabled: section === "departments",
  });
  const wardsQuery = useQuery({
    queryKey: queryKeys.hms("admin").wards(),
    queryFn: ({ signal }) => hmsApi.listWards("admin", signal),
    enabled: section === "beds",
  });
  const modelsQuery = useQuery({
    queryKey: queryKeys.platform("admin").models(),
    queryFn: ({ signal }) => platformApi.listModels("admin", signal),
    enabled: section === "automation",
  });
  const rulesQuery = useQuery({
    queryKey: queryKeys.platform("admin").rules(),
    queryFn: ({ signal }) => platformApi.listRules("admin", signal),
    enabled: section === "automation",
  });
  const automationJobsQuery = useQuery({
    queryKey: queryKeys.platform("admin").automationJobs(),
    queryFn: ({ signal }) => platformApi.listAutomationJobs(signal),
    enabled: section === "automation",
  });
  const auditQuery = useQuery({
    queryKey: queryKeys.hms("admin").audit(),
    queryFn: ({ signal }) => hmsApi.listAuditLogs(signal),
    enabled: section === "audit",
  });

  const createDeptMutation = useMutation({
    mutationFn: hmsApi.createDepartment,
    onSuccess: (dept) => {
      setDeptName("");
      setDeptCode("");
      pushToast({ tone: "success", title: `Department ${dept.code} added` });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("admin").departments(),
      });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Failed to add department",
        description: err instanceof ApiClientError ? err.message : "Try another code.",
      });
    },
  });

  const createStaffMutation = useMutation({
    mutationFn: () =>
      hmsApi.createStaff({
        full_name: staffName,
        email: staffEmail,
        password: staffPassword,
        role: staffRole,
        preferred_locale: "en",
      }),
    onSuccess: (user) => {
      setStaffOpen(false);
      setStaffName("");
      setStaffEmail("");
      pushToast({
        tone: "success",
        title: "Staff account created",
        description: `${user.full_name} (${user.roles.join(", ")})`,
      });
      queryClient.invalidateQueries({ queryKey: queryKeys.hms("admin").users() });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Staff creation failed",
        description:
          err instanceof ApiClientError ? err.message : "Verify email uniqueness.",
      });
    },
  });

  const runAutomationMutation = useMutation({
    mutationFn: platformApi.runDueAutomation,
    onSuccess: (res) => {
      pushToast({
        tone: "success",
        title: "Automation cycle finished",
        description: `${res.reminders_dispatched} reminder(s) queued across ${res.external_channels}.`,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.platform("admin").automationJobs(),
      });
    },
  });

  const filteredAudit = React.useMemo(() => {
    const auditLogs = auditQuery.data ?? [];
    const q = auditFilter.trim().toLowerCase();
    if (!q) return auditLogs;
    return auditLogs.filter(
      (entry) =>
        entry.action.toLowerCase().includes(q) ||
        entry.actor_role.toLowerCase().includes(q) ||
        entry.resource_type.toLowerCase().includes(q)
    );
  }, [auditQuery.data, auditFilter]);

  function exportAuditCsv() {
    const header = ["Timestamp", "Action", "Role", "Resource Type", "Trace ID"];
    const rows = filteredAudit.map((r) => [
      r.created_at,
      r.action,
      r.actor_role,
      r.resource_type,
      r.trace_id,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caresense-audit-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const auditColumns: DataTableColumnDef<AuditLogEntry>[] = [
    {
      accessorKey: "created_at",
      header: "Timestamp",
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {new Date(row.original.created_at).toLocaleString()}
        </span>
      ),
    },
    { accessorKey: "action", header: "Action" },
    { accessorKey: "actor_role", header: "Role" },
    { accessorKey: "resource_type", header: "Resource" },
    { accessorKey: "trace_id", header: "Trace ID" },
  ];

  const counts = analyticsQuery.data?.counts;

  if (section === "departments") {
    return (
      <Card id="departments">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Departments &amp; Staff Directory</CardTitle>
            <CardDescription>
              Manage hospital departments, doctors, and non-clinical staff accounts.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PdfExportButton
              label="Export Directory PDF"
              disabled={
                (departmentsQuery.data ?? []).length === 0 &&
                (doctorsQuery.data ?? []).length === 0 &&
                (usersQuery.data ?? []).length === 0
              }
              onExport={() =>
                exportDepartmentsStaffPdf({
                  departments: departmentsQuery.data ?? [],
                  doctors: doctorsQuery.data ?? [],
                  users: usersQuery.data ?? [],
                })
              }
            />
            <Dialog open={staffOpen} onOpenChange={setStaffOpen}>
              <DialogTrigger
                render={
                  <Button type="button" size="sm" variant="outline">
                    <UserPlus className="size-3.5" aria-hidden="true" />
                    <span>Add Staff</span>
                  </Button>
                }
              />
            <DialogContent title="Provision Staff Account">
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  createStaffMutation.mutate();
                }}
              >
                <div className="space-y-1">
                  <Label htmlFor="st-name">Full Name</Label>
                  <Input
                    id="st-name"
                    required
                    value={staffName}
                    onChange={(e) => setStaffName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="st-email">Work Email</Label>
                  <Input
                    id="st-email"
                    type="email"
                    required
                    value={staffEmail}
                    onChange={(e) => setStaffEmail(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="st-role">Assigned Role</Label>
                  <select
                    id="st-role"
                    value={staffRole}
                    onChange={(e) =>
                      setStaffRole(
                        e.target.value as "doctor" | "receptionist" | "admin"
                      )
                    }
                    className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                  >
                    <option value="doctor">Doctor</option>
                    <option value="receptionist">Receptionist</option>
                    <option value="admin">Hospital Administrator</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="st-pw">Initial Credential</Label>
                  <Input
                    id="st-pw"
                    type="password"
                    required
                    minLength={8}
                    value={staffPassword}
                    onChange={(e) => setStaffPassword(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={createStaffMutation.isPending}>
                  Create Staff Account
                </Button>
              </form>
            </DialogContent>
          </Dialog>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <form
            className="flex flex-wrap items-end gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              createDeptMutation.mutate({ name: deptName, code: deptCode });
            }}
          >
            <div className="min-w-44 flex-1 space-y-1">
              <Label htmlFor="dept-name">Department Name</Label>
              <Input
                id="dept-name"
                required
                value={deptName}
                onChange={(e) => setDeptName(e.target.value)}
              />
            </div>
            <div className="w-28 space-y-1">
              <Label htmlFor="dept-code">Code</Label>
              <Input
                id="dept-code"
                required
                value={deptCode}
                onChange={(e) => setDeptCode(e.target.value)}
              />
            </div>
            <Button type="submit" disabled={createDeptMutation.isPending}>
              Add Department
            </Button>
          </form>

          <div className="space-y-2 text-xs">
            <p className="font-semibold">
              Departments ({(departmentsQuery.data ?? []).length})
            </p>
            <div className="flex flex-wrap gap-2">
              {(departmentsQuery.data ?? []).map((d) => (
                <div
                  key={d.id}
                  className="flex items-center gap-2 rounded-md border px-2.5 py-1.5"
                >
                  <span className="font-medium">
                    {d.code} — {d.name}
                  </span>
                  <StatusPill tone="stable" label={d.is_active ? "Active" : "Inactive"} />
                </div>
              ))}
            </div>
          </div>

          <div className="space-y-2 border-t pt-4 text-xs">
            <p className="font-semibold">
              Active Doctors ({(doctorsQuery.data ?? []).length}) · Staff Accounts (
              {(usersQuery.data ?? []).length})
            </p>
            <div className="grid gap-2 sm:grid-cols-2">
              {(doctorsQuery.data ?? []).map((doc) => (
                <div
                  key={doc.id}
                  className="flex items-center justify-between rounded border px-3 py-2"
                >
                  <span>
                    <strong>{doc.full_name}</strong> · {doc.specialization} (
                    {doc.department_name})
                  </span>
                  <span className="font-mono text-muted-foreground">
                    {doc.registration_no}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (section === "beds") {
    return (
      <Card id="beds">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Hospital Ward &amp; Bed Occupancy</CardTitle>
            <CardDescription>
              Real-time capacity governance across all hospital wards.
            </CardDescription>
          </div>
          <PdfExportButton
            label="Export Capacity PDF"
            disabled={(wardsQuery.data ?? []).length === 0}
            onExport={() =>
              exportWardBedReportPdf({
                wards: wardsQuery.data ?? [],
                portalLabel: "Hospital Administration",
              })
            }
          />
        </CardHeader>
        <CardContent className="space-y-3 text-xs">
          {(wardsQuery.data ?? []).map((w) => {
            const occupied = w.beds.filter((b) => b.status !== "available").length;
            return (
              <div key={w.id} className="space-y-2 rounded-md border p-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">
                    {w.name} ({w.code})
                  </span>
                  <span className="text-muted-foreground tabular-nums">
                    {occupied} / {w.beds.length} occupied
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {w.beds.map((b) => (
                    <StatusPill
                      key={b.id}
                      tone={b.status === "available" ? "stable" : "warning"}
                      label={`${b.bed_code}: ${b.status}`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </CardContent>
      </Card>
    );
  }

  if (section === "automation") {
    return (
      <Card id="automation">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Automation Runner &amp; AI Governance</CardTitle>
            <CardDescription>
              Scheduled care reminders, clinical rules oversight, and model registry auditability.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <PdfExportButton
              label="Export Governance PDF"
              onExport={() =>
                exportAutomationGovernancePdf({
                  models: modelsQuery.data ?? [],
                  rules: rulesQuery.data ?? [],
                  jobs: automationJobsQuery.data ?? [],
                })
              }
            />
            <Button
              type="button"
              size="sm"
              disabled={runAutomationMutation.isPending}
              onClick={() => runAutomationMutation.mutate()}
            >
              <Play className="size-3.5" aria-hidden="true" />
              <span>Run Due Reminders</span>
            </Button>
          </div>
        </CardHeader>
        <CardContent className="grid gap-4 lg:grid-cols-2">
          <div className="space-y-2 text-xs">
            <p className="font-semibold">Recent Automation Jobs</p>
            {(automationJobsQuery.data ?? []).slice(0, 8).map((job) => (
              <div key={job.id} className="rounded-md border p-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold">{job.job_type}</span>
                  <StatusPill tone="info" label={job.status} />
                </div>
                <p className="mt-1 text-muted-foreground">{job.summary}</p>
              </div>
            ))}
          </div>
          <div className="space-y-2 text-xs">
            <p className="font-semibold">
              AI Models ({(modelsQuery.data ?? []).length}) &amp; Clinical Rules (
              {(rulesQuery.data ?? []).length})
            </p>
            {(modelsQuery.data ?? []).map((m) => (
              <div key={m.id} className="rounded-md border p-2.5">
                <p className="font-semibold">{m.display_name}</p>
                <p className="text-muted-foreground">{m.limitations}</p>
              </div>
            ))}
            {(rulesQuery.data ?? []).map((r) => (
              <div
                key={r.id}
                className="flex items-center justify-between rounded border px-2.5 py-1.5"
              >
                <span>
                  {r.name} (<code>{r.metric_key}</code> {r.operator} {r.threshold_value})
                </span>
                <StatusPill
                  tone={
                    r.severity === "critical" || r.severity === "high"
                      ? "critical"
                      : "warning"
                  }
                  label={r.severity}
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    );
  }

  if (section === "audit") {
    return (
      <Card id="audit">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Governance Audit Log</CardTitle>
            <CardDescription>
              Traceable administrative and clinical events with CSV export.
            </CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Input
              aria-label="Filter audit logs"
              placeholder="Filter action, role, or resource..."
              className="w-56"
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
            />
            <Button type="button" size="sm" variant="outline" onClick={exportAuditCsv}>
              <Download className="size-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </Button>
            <PdfExportButton
              label="Export PDF"
              disabled={filteredAudit.length === 0}
              onExport={() =>
                exportAuditLogPdf({
                  entries: filteredAudit,
                  filterQuery: auditFilter.trim(),
                })
              }
            />
          </div>
        </CardHeader>
        <CardContent>
          <DataTable
            columns={auditColumns}
            data={filteredAudit}
            caption="Hospital governance audit logs"
            isLoading={auditQuery.isPending}
            isError={auditQuery.isError}
            error={auditQuery.error}
            onRetry={() => auditQuery.refetch()}
          />
        </CardContent>
      </Card>
    );
  }

  // Overview page
  const quickModules = [
    {
      href: "/admin/departments",
      title: "Departments & Staff",
      desc: "Create departments and provision doctor/staff accounts.",
      icon: Building2,
    },
    {
      href: "/admin/beds",
      title: "Wards & Beds",
      desc: "Inspect real-time hospital ward and bed capacity.",
      icon: ClipboardList,
    },
    {
      href: "/admin/automation",
      title: "Automation & AI Policy",
      desc: "Trigger reminder jobs and review AI model & rule governance.",
      icon: Sparkles,
    },
    {
      href: "/admin/audit",
      title: "Audit Logs",
      desc: "Search clinical/operational trace records and export CSV.",
      icon: ShieldAlert,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-muted-foreground">
            Hospital Executive Operations Snapshot
          </h2>
        </div>
        <PdfExportButton
          label="Export Executive Report (PDF)"
          variant="default"
          disabled={!analyticsQuery.data}
          onExport={() => {
            if (!analyticsQuery.data) {
              throw new Error("Analytics data is still loading.");
            }
            return exportAnalyticsExecutivePdf({
              analytics: analyticsQuery.data,
            });
          }}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Registered Patients</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              <AnimatedCounter value={counts?.patients ?? 0} />
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Bed Occupancy</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {counts?.occupied_beds ?? 0} / {counts?.total_beds ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Active Recovery / Open Alerts</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {counts?.active_recovery_programmes ?? 0} /{" "}
              {counts?.open_clinical_alerts ?? 0}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Collected / Billed (INR)</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              ₹{analyticsQuery.data?.billing_totals.collected ?? "0.00"} / ₹
              {analyticsQuery.data?.billing_totals.billed ?? "0.00"}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <AnalyticsSuite analytics={analyticsQuery.data} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {quickModules.map((mod) => {
          const Icon = mod.icon;
          return (
            <Link
              key={mod.href}
              href={mod.href}
              className="group rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
            >
              <div className="flex items-center justify-between">
                <Icon className="size-4 text-primary" aria-hidden="true" />
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <p className="mt-2 font-semibold">{mod.title}</p>
              <p className="mt-1 text-xs text-muted-foreground">{mod.desc}</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
