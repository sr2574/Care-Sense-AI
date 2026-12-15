"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowRight,
  CalendarClock,
  ClipboardList,
  PhoneCall,
  Printer,
} from "lucide-react";
import { useTranslations } from "next-intl";

import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { QueryStateView } from "@/components/shared/query-state";
import { StatusPill } from "@/components/shared/status-pill";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useToast } from "@/components/ui/toast";
import { MultilingualAssistantPanel } from "@/features/platform/multilingual-assistant";
import { PatientRecoveryPanel } from "@/features/platform/patient-recovery-panel";
import { platformApi } from "@/features/platform/api";
import {
  exportAppointmentsPdf,
  exportInvoiceReceiptPdf,
  exportPatientCompleteReportPdf,
} from "@/features/reports/pdf-exporters";
import { Link } from "@/i18n/navigation";
import { queryKeys } from "@/lib/query-keys";
import { hmsApi } from "./api";

export type PatientSection =
  | "overview"
  | "recovery"
  | "care-plan"
  | "appointments"
  | "assistant";

export function PatientWorkspace({
  section = "overview",
}: {
  section?: PatientSection;
}) {
  const tPortal = useTranslations("patientPortal");
  const tNav = useTranslations("nav");
  const tCommon = useTranslations("common");
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const profileQuery = useQuery({
    queryKey: queryKeys.hms("patient").patientMe(),
    queryFn: ({ signal }) => hmsApi.getMyPatientProfile(signal),
    retry: false,
  });

  const patientId = profileQuery.data?.id ?? "";

  const emrQuery = useQuery({
    queryKey: queryKeys.hms("patient").emr(patientId),
    queryFn: ({ signal }) => hmsApi.getPatientEmr(patientId, "patient", signal),
    enabled: Boolean(patientId) && (section === "overview" || section === "care-plan"),
  });

  const releasedImagingQuery = useQuery({
    queryKey: queryKeys.platform("patient").releasedImaging(patientId),
    queryFn: ({ signal }) =>
      platformApi.listReleasedImaging(patientId, "patient", signal),
    enabled: Boolean(patientId) && (section === "overview" || section === "care-plan"),
  });

  const appointmentsQuery = useQuery({
    queryKey: queryKeys.hms("patient").appointments(),
    queryFn: ({ signal }) => hmsApi.listAppointments("patient", signal),
    enabled: section === "overview" || section === "appointments",
  });

  const invoicesQuery = useQuery({
    queryKey: queryKeys.hms("patient").invoices(),
    queryFn: ({ signal }) => hmsApi.listInvoices("patient", signal),
    enabled: section === "overview",
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => hmsApi.cancelAppointment(id, "patient"),
    onSuccess: () => {
      pushToast({ tone: "info", title: tPortal("cancelAppointment") });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("patient").appointments(),
      });
    },
  });

  const profile = profileQuery.data;
  const appointments = appointmentsQuery.data ?? [];
  const prescriptions = emrQuery.data?.prescriptions ?? [];
  const releasedImaging = releasedImagingQuery.data ?? [];
  const invoices = invoicesQuery.data ?? [];

  if (section === "recovery") {
    return (
      <PatientRecoveryPanel
        patientId={patientId}
        patient={profile ?? null}
        mode="recovery"
      />
    );
  }

  if (section === "assistant") {
    return <MultilingualAssistantPanel patientId={patientId} />;
  }

  if (section === "care-plan") {
    return (
      <div className="space-y-6">
        <PatientRecoveryPanel
          patientId={patientId}
          patient={profile ?? null}
          prescriptions={prescriptions}
          mode="care-plan"
        />

        <Card>
          <CardHeader>
            <CardTitle>{tPortal("prescriptionsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {prescriptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tPortal("noPrescriptions")}
              </p>
            ) : (
              prescriptions.map((rx) => (
                <div key={rx.id} className="space-y-1.5 rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <StatusPill tone="stable" label={rx.status} />
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {new Date(rx.issued_at).toLocaleDateString()}
                    </span>
                  </div>
                  {rx.items.map((item) => (
                    <div key={item.id}>
                      <span className="font-semibold">{item.medication_name}</span> —{" "}
                      {item.dosage} · {item.frequency} ({item.duration_days}d)
                    </div>
                  ))}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  if (section === "appointments") {
    return (
      <Card id="appointments">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <CardTitle>{tPortal("upcomingAppointments")}</CardTitle>
          <PdfExportButton
            label="Export Appointments PDF"
            disabled={appointments.length === 0}
            onExport={() =>
              exportAppointmentsPdf({
                appointments,
                patientNameById: new Map(
                  profile ? [[profile.id, `${profile.full_name} (${profile.mrn})`]] : []
                ),
                portalLabel: "Patient Care Portal",
                singlePatient: profile ?? null,
              })
            }
          />
        </CardHeader>
        <CardContent className="space-y-3">
          <QueryStateView
            isLoading={appointmentsQuery.isPending}
            isError={appointmentsQuery.isError}
            error={appointmentsQuery.error}
            isEmpty={appointments.length === 0}
            emptyMessage={tPortal("noAppointments")}
            onRetry={() => appointmentsQuery.refetch()}
          >
            <div className="space-y-2.5">
              {appointments.map((appt) => (
                <div
                  key={appt.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3"
                >
                  <div>
                    <p className="text-sm font-medium">{appt.reason}</p>
                    <p className="text-xs text-muted-foreground tabular-nums">
                      {new Date(appt.scheduled_start).toLocaleString()}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <StatusPill
                      tone={appt.status === "cancelled" ? "warning" : "stable"}
                      label={appt.status}
                    />
                    {appt.status === "scheduled" && (
                      <AlertDialog>
                        <AlertDialogTrigger
                          render={
                            <Button
                              type="button"
                              size="touch"
                              variant="outline"
                              disabled={cancelMutation.isPending}
                            >
                              {tPortal("cancelAppointment")}
                            </Button>
                          }
                        />
                        <AlertDialogContent
                          title={tPortal("confirmCancelTitle")}
                          description={tPortal("confirmCancelBody")}
                          confirmLabel={tCommon("confirm")}
                          cancelLabel={tCommon("close")}
                          destructive
                          onConfirm={() => cancelMutation.mutate(appt.id)}
                        />
                      </AlertDialog>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </QueryStateView>
        </CardContent>
      </Card>
    );
  }

  // Overview hub + key clinical summary
  const portalCards = [
    { href: "/patient/recovery", label: tNav("myRecovery"), icon: Activity },
    { href: "/patient/care-plan", label: tNav("myCarePlan"), icon: ClipboardList },
    { href: "/patient/appointments", label: tNav("appointments"), icon: CalendarClock },
    { href: "/patient/assistant", label: tNav("assistant"), icon: PhoneCall },
  ];

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-2">
          <div>
            <CardTitle>{profile ? profile.full_name : tPortal("title")}</CardTitle>
            <CardDescription className="tabular-nums">
              {profile
                ? `${tPortal("mrnLabel")}: ${profile.mrn} · ${profile.blood_group ?? "Blood group pending"}`
                : tPortal("subtitle")}
            </CardDescription>
          </div>
          <div className="print:hidden flex flex-wrap gap-2">
            <PdfExportButton
              label="Export Full Health PDF"
              variant="default"
              disabled={!patientId}
              onExport={async () => {
                const [emr, carePlans, timeline] = await Promise.all([
                  emrQuery.data
                    ? Promise.resolve(emrQuery.data)
                    : hmsApi.getPatientEmr(patientId, "patient"),
                  platformApi.getCarePlans(patientId, "patient").catch(() => []),
                  platformApi.getTimeline(patientId, "patient").catch(() => null),
                ]);
                return exportPatientCompleteReportPdf({
                  emr,
                  portalLabel: "Patient Care Portal",
                  carePlans,
                  timeline,
                  releasedImaging,
                  appointments,
                  invoices,
                });
              }}
            />
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => window.print()}
            >
              <Printer className="size-3.5" aria-hidden="true" />
              <span>{tPortal("printRx")}</span>
            </Button>
          </div>
        </CardHeader>
      </Card>

      <div className="print:hidden grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {portalCards.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex min-h-24 flex-col justify-between rounded-lg border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-muted/30"
            >
              <div className="flex items-center justify-between">
                <Icon className="size-5 text-primary" aria-hidden="true" />
                <ArrowRight
                  className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
              <span className="mt-3 text-sm font-semibold">{item.label}</span>
            </Link>
          );
        })}
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{tPortal("prescriptionsTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {prescriptions.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tPortal("noPrescriptions")}
              </p>
            ) : (
              prescriptions.map((rx) => (
                <div key={rx.id} className="space-y-1.5 rounded-md border p-3 text-sm">
                  <div className="flex items-center justify-between">
                    <StatusPill tone="stable" label={rx.status} />
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {new Date(rx.issued_at).toLocaleDateString()}
                    </span>
                  </div>
                  {rx.items.map((item) => (
                    <div key={item.id}>
                      <span className="font-semibold">{item.medication_name}</span> —{" "}
                      {item.dosage} · {item.frequency} ({item.duration_days}d)
                    </div>
                  ))}
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{tPortal("releasedImagingTitle")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {releasedImaging.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                {tPortal("noReleasedImaging")}
              </p>
            ) : (
              <div className="space-y-2">
                {releasedImaging.map((rep) => (
                  <div key={rep.study_id} className="rounded-md border p-2.5 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">{rep.clinical_indication}</span>
                      <StatusPill tone="info" label={rep.decision} />
                    </div>
                    <p className="mt-1 text-muted-foreground">{rep.review_notes}</p>
                  </div>
                ))}
              </div>
            )}

            {invoices.length > 0 && (
              <div className="border-t pt-3">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  Hospital Billing ({invoices.length})
                </h3>
                <div className="mt-2 space-y-1.5">
                  {invoices.map((inv) => (
                    <div
                      key={inv.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded border px-2.5 py-1.5 text-xs tabular-nums"
                    >
                      <span>{inv.invoice_number}</span>
                      <div className="flex items-center gap-2">
                        <span>
                          ₹{inv.paid_amount} / ₹{inv.total_amount} ({inv.status})
                        </span>
                        <PdfExportButton
                          label="PDF"
                          variant="ghost"
                          onExport={() =>
                            exportInvoiceReceiptPdf({
                              invoice: inv,
                              patientName: profile?.full_name ?? "Patient",
                              patientMrn: profile?.mrn,
                              portalLabel: "Patient Care Portal",
                            })
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
