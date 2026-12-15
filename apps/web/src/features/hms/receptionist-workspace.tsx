"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowRight,
  Building2,
  CalendarClock,
  Download,
  FileText,
  ListOrdered,
  Printer,
  Users,
} from "lucide-react";

import { DataTable, type DataTableColumnDef } from "@/components/shared/data-table";
import { PdfExportButton } from "@/components/shared/pdf-export-button";
import { StatusPill } from "@/components/shared/status-pill";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTrigger,
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";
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
  exportAppointmentsPdf,
  exportBillingLedgerPdf,
  exportInvoiceReceiptPdf,
  exportPatientDirectoryPdf,
  exportPatientFrontDeskRecordPdf,
  exportQueueSheetPdf,
  exportWardBedReportPdf,
} from "@/features/reports/pdf-exporters";
import { useDebounce } from "@/hooks/use-debounce";
import { Link } from "@/i18n/navigation";
import { ApiClientError } from "@/lib/api-client";
import { formatPaiseDecimal, parsePaise, subtractMoney } from "@/lib/currency";
import { queryKeys } from "@/lib/query-keys";
import { type InvoiceRecord, type PatientRecord, hmsApi } from "./api";

export type ReceptionistSection =
  | "overview"
  | "patients"
  | "appointments"
  | "queue"
  | "beds"
  | "billing";

export function ReceptionistWorkspace({
  section = "overview",
}: {
  section?: ReceptionistSection;
}) {
  const queryClient = useQueryClient();
  const { pushToast } = useToast();

  const [search, setSearch] = React.useState("");
  const [sexFilter, setSexFilter] = React.useState<"all" | "female" | "male" | "other">("all");
  const debouncedSearch = useDebounce(search.trim(), 250);
  const [errorBanner, setErrorBanner] = React.useState<string | null>(null);

  const [fullName, setFullName] = React.useState("");
  const [dob, setDob] = React.useState("1990-01-01");
  const [sex, setSex] = React.useState<"male" | "female" | "other">("female");
  const [bloodGroup, setBloodGroup] = React.useState("O+");
  const [phone, setPhone] = React.useState("");

  const [apptPatientId, setApptPatientId] = React.useState("");
  const [apptDoctorId, setApptDoctorId] = React.useState("");
  const [apptDateTime, setApptDateTime] = React.useState(() => {
    const dt = new Date(Date.now() + 2 * 3600 * 1000);
    dt.setMinutes(0, 0, 0);
    return dt.toISOString().slice(0, 16);
  });
  const [apptDuration, setApptDuration] = React.useState(30);
  const [apptReason, setApptReason] = React.useState("");

  const [queuePatientId, setQueuePatientId] = React.useState("");
  const [queueDoctorId, setQueueDoctorId] = React.useState("");

  const [admitPatientId, setAdmitPatientId] = React.useState("");
  const [admitDoctorId, setAdmitDoctorId] = React.useState("");
  const [admitBedId, setAdmitBedId] = React.useState("");
  const [admitReason, setAdmitReason] = React.useState("");

  const [invPatientId, setInvPatientId] = React.useState("");
  const [invDesc, setInvDesc] = React.useState("Specialist Consultation Fee");
  const [invPrice, setInvPrice] = React.useState("800.00");
  const [payMethod, setPayMethod] = React.useState<
    "cash" | "upi" | "card_pos" | "bank_transfer"
  >("upi");
  const [receiptInvoice, setReceiptInvoice] = React.useState<InvoiceRecord | null>(
    null
  );

  const patientsQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").patients(debouncedSearch),
    queryFn: ({ signal }) =>
      hmsApi.listPatients(debouncedSearch, "receptionist", signal),
  });
  const doctorsQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").doctors(),
    queryFn: ({ signal }) => hmsApi.listDoctors("receptionist", signal),
    enabled:
      section === "appointments" || section === "queue" || section === "beds",
  });
  const appointmentsQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").appointments(),
    queryFn: ({ signal }) => hmsApi.listAppointments("receptionist", signal),
    enabled: section === "overview" || section === "appointments",
  });
  const queueQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").queue(),
    queryFn: ({ signal }) => hmsApi.listQueue("receptionist", signal),
    enabled: section === "overview" || section === "queue",
  });
  const wardsQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").wards(),
    queryFn: ({ signal }) => hmsApi.listWards("receptionist", signal),
    enabled: section === "overview" || section === "beds",
  });
  const invoicesQuery = useQuery({
    queryKey: queryKeys.hms("receptionist").invoices(),
    queryFn: ({ signal }) => hmsApi.listInvoices("receptionist", signal),
    enabled: section === "overview" || section === "billing",
  });

  const registerMutation = useMutation({
    mutationFn: (body: {
      full_name: string;
      date_of_birth: string;
      sex: "male" | "female" | "other";
      blood_group?: string;
      phone: string;
    }) => hmsApi.registerPatient(body, "receptionist"),
    onSuccess: (created) => {
      setFullName("");
      setPhone("");
      setErrorBanner(null);
      pushToast({
        tone: "success",
        title: "Patient registered",
        description: `${created.full_name} (${created.mrn})`,
      });
      queryClient.invalidateQueries({
        queryKey: ["hms", "receptionist", "patients"],
      });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to register patient.";
      setErrorBanner(msg);
      pushToast({ tone: "error", title: "Registration error", description: msg });
    },
  });

  const bookMutation = useMutation({
    mutationFn: (body: {
      patient_id: string;
      doctor_id: string;
      scheduled_start: string;
      duration_minutes: number;
      reason: string;
    }) => hmsApi.bookAppointment(body, "receptionist"),
    onSuccess: () => {
      setApptReason("");
      setErrorBanner(null);
      pushToast({ tone: "success", title: "Appointment scheduled" });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").appointments(),
      });
    },
    onError: (err) => {
      const msg =
        err instanceof ApiClientError ? err.message : "Failed to book appointment.";
      setErrorBanner(msg);
      pushToast({ tone: "error", title: "Booking conflict", description: msg });
    },
  });

  const cancelApptMutation = useMutation({
    mutationFn: (id: string) => hmsApi.cancelAppointment(id, "receptionist"),
    onSuccess: () => {
      pushToast({ tone: "info", title: "Appointment cancelled" });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").appointments(),
      });
    },
  });

  const queueMutation = useMutation({
    mutationFn: (body: { patient_id: string; doctor_id: string }) =>
      hmsApi.checkInQueue(body, "receptionist"),
    onSuccess: (q) => {
      setErrorBanner(null);
      pushToast({
        tone: "success",
        title: `Checked in — Token #${q.token_number}`,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").queue(),
      });
    },
  });

  const admitMutation = useMutation({
    mutationFn: () =>
      hmsApi.admitPatient(
        {
          patient_id: selectedAdmitPatient,
          admitting_doctor_id: selectedAdmitDoctor,
          bed_id: selectedBedId,
          admission_reason: admitReason,
        },
        "receptionist"
      ),
    onSuccess: () => {
      setAdmitReason("");
      pushToast({ tone: "success", title: "Patient admitted & bed allocated" });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").wards(),
      });
    },
    onError: (err) => {
      pushToast({
        tone: "error",
        title: "Admission failed",
        description:
          err instanceof ApiClientError ? err.message : "Bed allocation conflict.",
      });
    },
  });

  const createInvoiceMutation = useMutation({
    mutationFn: () =>
      hmsApi.createInvoice(
        {
          patient_id: selectedInvPatient,
          items: [
            {
              service_type: "consultation",
              description: invDesc.trim(),
              quantity: 1,
              unit_price: formatPaiseDecimal(parsePaise(invPrice)),
            },
          ],
        },
        "receptionist"
      ),
    onSuccess: (inv) => {
      pushToast({
        tone: "success",
        title: `Invoice ${inv.invoice_number} created`,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").invoices(),
      });
    },
  });

  const paymentMutation = useMutation({
    mutationFn: ({ id, amount }: { id: string; amount: string }) =>
      hmsApi.recordPayment(id, { amount, payment_method: payMethod }, "receptionist"),
    onSuccess: (inv) => {
      setErrorBanner(null);
      pushToast({
        tone: "success",
        title: `Payment recorded for ${inv.invoice_number}`,
      });
      queryClient.invalidateQueries({
        queryKey: queryKeys.hms("receptionist").invoices(),
      });
    },
  });

  const patients = React.useMemo(
    () => patientsQuery.data ?? [],
    [patientsQuery.data]
  );
  const doctors = doctorsQuery.data ?? [];
  const wards = wardsQuery.data ?? [];
  const availableBeds = wards.flatMap((w) =>
    w.beds
      .filter((b) => b.status === "available")
      .map((b) => ({ id: b.id, label: `${w.code} — Bed ${b.bed_code}` }))
  );

  const selectedPatient = apptPatientId || patients[0]?.id || "";
  const selectedDoctor = apptDoctorId || doctors[0]?.id || "";
  const selectedQueuePatient = queuePatientId || patients[0]?.id || "";
  const selectedQueueDoctor = queueDoctorId || doctors[0]?.id || "";
  const selectedAdmitPatient = admitPatientId || patients[0]?.id || "";
  const selectedAdmitDoctor = admitDoctorId || doctors[0]?.id || "";
  const selectedBedId = admitBedId || availableBeds[0]?.id || "";
  const selectedInvPatient = invPatientId || patients[0]?.id || "";

  const patientNameById = React.useMemo(
    () => new Map(patients.map((p) => [p.id, `${p.full_name} (${p.mrn})`])),
    [patients]
  );

  const filteredPatients = React.useMemo(() => {
    if (sexFilter === "all") return patients;
    return patients.filter((p) => p.sex.toLowerCase() === sexFilter);
  }, [patients, sexFilter]);

  function exportPatientsCsv() {
    const header = ["MRN", "Full Name", "DOB", "Sex", "Blood Group", "Phone", "Status"];
    const rows = filteredPatients.map((p) => [
      p.mrn,
      p.full_name,
      p.date_of_birth,
      p.sex,
      p.blood_group ?? "",
      p.phone,
      p.status,
    ]);
    const csv = [header, ...rows]
      .map((line) => line.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `caresense-patients-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const patientColumns: DataTableColumnDef<PatientRecord>[] = [
    {
      accessorKey: "mrn",
      header: "MRN",
      cell: ({ row }) => (
        <span className="font-mono text-xs tabular-nums">{row.original.mrn}</span>
      ),
    },
    { accessorKey: "full_name", header: "Patient Name" },
    {
      accessorKey: "date_of_birth",
      header: "Age / Sex",
      cell: ({ row }) => {
        const dobDate = new Date(row.original.date_of_birth);
        const age = Number.isNaN(dobDate.getTime())
          ? "—"
          : `${Math.max(0, new Date().getFullYear() - dobDate.getFullYear())}y`;
        return (
          <span className="text-xs capitalize tabular-nums">
            {age} · {row.original.sex}
          </span>
        );
      },
    },
    { accessorKey: "blood_group", header: "Blood Group" },
    { accessorKey: "phone", header: "Phone" },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <StatusPill tone="stable" label={row.original.status} />
      ),
    },
    {
      id: "actions",
      header: "Actions",
      cell: ({ row }) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <Link
            href={`/doctor/patients?patientId=${encodeURIComponent(row.original.id)}`}
            className="inline-flex h-8 items-center rounded border bg-background px-2 text-xs font-medium hover:bg-muted"
          >
            Open EMR
          </Link>
          <PdfExportButton
            label="PDF"
            className="h-8 px-2"
            onExport={async () => {
              const patient = row.original;
              const [appts, adms, invs, docs] = await Promise.all([
                hmsApi
                  .listAppointments("receptionist")
                  .then((all) => all.filter((a) => a.patient_id === patient.id))
                  .catch(() => []),
                hmsApi
                  .listAdmissions("receptionist")
                  .then((all) => all.filter((a) => a.patient_id === patient.id))
                  .catch(() => []),
                hmsApi
                  .listInvoices("receptionist")
                  .then((all) => all.filter((i) => i.patient_id === patient.id))
                  .catch(() => []),
                hmsApi.listDoctors("receptionist").catch(() => []),
              ]);
              return exportPatientFrontDeskRecordPdf({
                patient,
                appointments: appts,
                admissions: adms,
                invoices: invs,
                doctors: docs,
              });
            }}
          />
        </div>
      ),
    },
  ];

  const bannerBlock = errorBanner ? (
    <div
      role="alert"
      className="rounded-md border border-destructive/40 bg-red-50 px-4 py-2 text-sm text-red-900 dark:bg-red-950/60 dark:text-red-200"
    >
      {errorBanner}
    </div>
  ) : null;

  if (section === "patients") {
    return (
      <div className="space-y-6">
        {bannerBlock}
        <div className="grid gap-6 lg:grid-cols-12">
          <Card id="patients" className="lg:col-span-5">
            <CardHeader>
              <CardTitle>Register Patient</CardTitle>
              <CardDescription>Issues an automatic unique hospital MRN.</CardDescription>
            </CardHeader>
            <CardContent>
              <form
                className="grid gap-3 sm:grid-cols-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  registerMutation.mutate({
                    full_name: fullName,
                    date_of_birth: dob,
                    sex,
                    blood_group: bloodGroup || undefined,
                    phone,
                  });
                }}
              >
                <div className="space-y-1 sm:col-span-2">
                  <Label htmlFor="rec-name">Full Name</Label>
                  <Input
                    id="rec-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-dob">Date of Birth</Label>
                  <Input
                    id="rec-dob"
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-sex">Sex</Label>
                  <select
                    id="rec-sex"
                    value={sex}
                    onChange={(e) =>
                      setSex(e.target.value as "male" | "female" | "other")
                    }
                    className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-blood">Blood Group</Label>
                  <Input
                    id="rec-blood"
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="rec-phone">Phone Number</Label>
                  <Input
                    id="rec-phone"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Button type="submit" disabled={registerMutation.isPending}>
                    Register Patient Record
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-7">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
              <div>
                <CardTitle>Registered Patients</CardTitle>
                <CardDescription>Live hospital directory.</CardDescription>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Input
                  aria-label="Search patients by name or MRN"
                  placeholder="Search name or MRN..."
                  className="w-52"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
                <select
                  aria-label="Filter by recorded sex"
                  value={sexFilter}
                  onChange={(e) =>
                    setSexFilter(
                      e.target.value as "all" | "female" | "male" | "other"
                    )
                  }
                  className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
                >
                  <option value="all">All Sexes</option>
                  <option value="female">Female</option>
                  <option value="male">Male</option>
                  <option value="other">Other</option>
                </select>
                <Button type="button" size="sm" variant="outline" onClick={exportPatientsCsv}>
                  <Download className="size-3.5" aria-hidden="true" />
                  <span>Export CSV</span>
                </Button>
                <PdfExportButton
                  label="Export PDF"
                  disabled={filteredPatients.length === 0}
                  onExport={() =>
                    exportPatientDirectoryPdf({
                      patients: filteredPatients,
                      sexFilter,
                      searchQuery: search.trim(),
                    })
                  }
                />
              </div>
            </CardHeader>
            <CardContent>
              <DataTable
                columns={patientColumns}
                data={filteredPatients}
                caption="Registered patients directory"
                isLoading={patientsQuery.isPending}
                isError={patientsQuery.isError}
                error={patientsQuery.error}
                onRetry={() => patientsQuery.refetch()}
              />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (section === "appointments") {
    return (
      <div className="space-y-6">
        {bannerBlock}
        <Card id="appointments">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Book Appointment &amp; Manage Slots</CardTitle>
              <CardDescription>
                Schedule date/time slots with backend double-booking prevention.
              </CardDescription>
            </div>
            <PdfExportButton
              label="Export Appointments PDF"
              disabled={(appointmentsQuery.data ?? []).length === 0}
              onExport={() =>
                exportAppointmentsPdf({
                  appointments: appointmentsQuery.data ?? [],
                  patientNameById,
                  doctors,
                  portalLabel: "Receptionist & Front Desk",
                })
              }
            />
          </CardHeader>
          <CardContent className="grid gap-6 lg:grid-cols-2">
            <form
              className="grid gap-3 sm:grid-cols-2"
              onSubmit={(e) => {
                e.preventDefault();
                bookMutation.mutate({
                  patient_id: selectedPatient,
                  doctor_id: selectedDoctor,
                  scheduled_start: new Date(apptDateTime).toISOString(),
                  duration_minutes: apptDuration,
                  reason: apptReason,
                });
              }}
            >
              <div className="space-y-1">
                <Label htmlFor="appt-pt">Patient</Label>
                <select
                  id="appt-pt"
                  value={selectedPatient}
                  onChange={(e) => setApptPatientId(e.target.value)}
                  className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.mrn} · {p.full_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="appt-doc">Doctor</Label>
                <select
                  id="appt-doc"
                  value={selectedDoctor}
                  onChange={(e) => setApptDoctorId(e.target.value)}
                  className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.full_name} ({d.department_name})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="appt-dt">Date &amp; Time</Label>
                <Input
                  id="appt-dt"
                  type="datetime-local"
                  required
                  value={apptDateTime}
                  onChange={(e) => setApptDateTime(e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="appt-dur">Duration</Label>
                <select
                  id="appt-dur"
                  value={apptDuration}
                  onChange={(e) => setApptDuration(Number(e.target.value))}
                  className="flex h-11 w-full rounded-md border border-input bg-card px-3 text-sm"
                >
                  <option value={15}>15 minutes</option>
                  <option value={20}>20 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
              <div className="space-y-1 sm:col-span-2">
                <Label htmlFor="appt-reason">Visit Reason</Label>
                <Input
                  id="appt-reason"
                  required
                  placeholder="Consultation or follow-up"
                  value={apptReason}
                  onChange={(e) => setApptReason(e.target.value)}
                />
              </div>
              <div className="flex flex-wrap gap-2 sm:col-span-2">
                <Button type="submit" disabled={!selectedPatient || !selectedDoctor}>
                  Book Slot
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  disabled={!selectedPatient || !selectedDoctor}
                  onClick={() =>
                    queueMutation.mutate({
                      patient_id: selectedPatient,
                      doctor_id: selectedDoctor,
                    })
                  }
                >
                  Check In Queue
                </Button>
              </div>
            </form>

            <div className="space-y-2">
              <p className="text-xs font-semibold">Scheduled Appointments</p>
              <div className="max-h-96 space-y-2 overflow-y-auto text-xs">
                {(appointmentsQuery.data ?? []).map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5"
                  >
                    <div>
                      <p className="font-medium">
                        {patientNameById.get(a.patient_id) ?? a.patient_id} · {a.reason}
                      </p>
                      <p className="text-muted-foreground tabular-nums">
                        {new Date(a.scheduled_start).toLocaleString()}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusPill
                        tone={a.status === "cancelled" ? "warning" : "stable"}
                        label={a.status}
                      />
                      {a.status === "scheduled" && (
                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button type="button" size="sm" variant="outline">
                                Cancel
                              </Button>
                            }
                          />
                          <AlertDialogContent
                            title="Cancel scheduled appointment?"
                            description="The doctor time slot will immediately be released."
                            confirmLabel="Cancel appointment"
                            destructive
                            onConfirm={() => cancelApptMutation.mutate(a.id)}
                          />
                        </AlertDialog>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (section === "queue") {
    return (
      <Card id="queue">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>
              Today&apos;s Waiting Queue ({(queueQuery.data ?? []).length})
            </CardTitle>
            <CardDescription>Live clinic token sequence per physician.</CardDescription>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Queue patient"
              value={selectedQueuePatient}
              onChange={(e) => setQueuePatientId(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
            >
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.mrn} · {p.full_name}
                </option>
              ))}
            </select>
            <select
              aria-label="Queue doctor"
              value={selectedQueueDoctor}
              onChange={(e) => setQueueDoctorId(e.target.value)}
              className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
            >
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name}
                </option>
              ))}
            </select>
            <Button
              type="button"
              size="sm"
              disabled={!selectedQueuePatient || !selectedQueueDoctor}
              onClick={() =>
                queueMutation.mutate({
                  patient_id: selectedQueuePatient,
                  doctor_id: selectedQueueDoctor,
                })
              }
            >
              Issue Token
            </Button>
            <PdfExportButton
              label="Export Queue PDF"
              disabled={(queueQuery.data ?? []).length === 0}
              onExport={() =>
                exportQueueSheetPdf({
                  queue: queueQuery.data ?? [],
                  patientNameById,
                  doctors,
                })
              }
            />
          </div>
        </CardHeader>
        <CardContent>
          {(queueQuery.data ?? []).length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No patients checked into today&apos;s waiting queue.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {(queueQuery.data ?? []).map((q) => (
                <div key={q.id} className="rounded-md border p-3.5 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-sm font-bold tabular-nums">
                      Token #{q.token_number}
                    </span>
                    <StatusPill tone="info" label={q.status} />
                  </div>
                  <p className="mt-1.5 font-medium">
                    {patientNameById.get(q.patient_id) ?? q.patient_id}
                  </p>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    );
  }

  if (section === "beds") {
    return (
      <Card id="beds">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle>Wards, Beds &amp; Inpatient Admission</CardTitle>
            <CardDescription>
              Real-time occupancy with concurrency-safe bed allocation.
            </CardDescription>
          </div>
          <PdfExportButton
            label="Export Ward & Bed PDF"
            disabled={wards.length === 0}
            onExport={() =>
              exportWardBedReportPdf({
                wards,
                portalLabel: "Receptionist & Front Desk",
              })
            }
          />
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-2">
          <div className="space-y-2.5">
            {wards.map((ward) => (
              <div key={ward.id} className="rounded-md border p-3.5">
                <p className="text-sm font-semibold">
                  {ward.name} ({ward.code})
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {ward.beds.map((bed) => (
                    <StatusPill
                      key={bed.id}
                      tone={bed.status === "available" ? "stable" : "warning"}
                      label={`${bed.bed_code}: ${bed.status}`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <form
            className="space-y-3 rounded-md border p-4"
            onSubmit={(e) => {
              e.preventDefault();
              admitMutation.mutate();
            }}
          >
            <p className="text-sm font-semibold">Admit Patient to Available Bed</p>
            <div className="space-y-2">
              <Label htmlFor="admit-pt">Patient</Label>
              <select
                id="admit-pt"
                value={selectedAdmitPatient}
                onChange={(e) => setAdmitPatientId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 text-xs"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.mrn} · {p.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admit-doc">Admitting Doctor</Label>
              <select
                id="admit-doc"
                value={selectedAdmitDoctor}
                onChange={(e) => setAdmitDoctorId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 text-xs"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admit-bed">Available Bed</Label>
              <select
                id="admit-bed"
                value={selectedBedId}
                onChange={(e) => setAdmitBedId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 text-xs"
              >
                {availableBeds.length === 0 ? (
                  <option value="">No available beds</option>
                ) : (
                  availableBeds.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))
                )}
              </select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="admit-reason">Admission Reason</Label>
              <Input
                id="admit-reason"
                required
                placeholder="Post-operative observation..."
                value={admitReason}
                onChange={(e) => setAdmitReason(e.target.value)}
              />
            </div>
            <Button
              type="submit"
              disabled={
                !selectedAdmitPatient ||
                !selectedAdmitDoctor ||
                !selectedBedId ||
                admitMutation.isPending
              }
            >
              Admit &amp; Allocate Bed
            </Button>
          </form>
        </CardContent>
      </Card>
    );
  }

  if (section === "billing") {
    return (
      <>
        <Card id="billing">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Billing &amp; Invoices</CardTitle>
              <CardDescription>
                Create itemized hospital invoices and settle balances using exact paise arithmetic.
              </CardDescription>
            </div>
            <PdfExportButton
              label="Export Billing PDF"
              disabled={(invoicesQuery.data ?? []).length === 0}
              onExport={() =>
                exportBillingLedgerPdf({
                  invoices: invoicesQuery.data ?? [],
                  patientNameById,
                  portalLabel: "Receptionist & Front Desk",
                })
              }
            />
          </CardHeader>
          <CardContent className="space-y-4">
            <form
              className="grid gap-2 rounded-md border p-3 sm:grid-cols-3"
              onSubmit={(e) => {
                e.preventDefault();
                createInvoiceMutation.mutate();
              }}
            >
              <select
                aria-label="Invoice patient"
                value={selectedInvPatient}
                onChange={(e) => setInvPatientId(e.target.value)}
                className="flex h-10 w-full rounded-md border border-input bg-card px-2.5 text-xs"
              >
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.mrn} · {p.full_name}
                  </option>
                ))}
              </select>
              <Input
                aria-label="Service description"
                required
                value={invDesc}
                onChange={(e) => setInvDesc(e.target.value)}
              />
              <div className="flex gap-2">
                <Input
                  aria-label="Amount INR"
                  type="number"
                  min="1"
                  step="0.01"
                  required
                  value={invPrice}
                  onChange={(e) => setInvPrice(e.target.value)}
                />
                <Button
                  type="submit"
                  size="sm"
                  disabled={!selectedInvPatient || createInvoiceMutation.isPending}
                >
                  Issue
                </Button>
              </div>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium">Payment Method:</span>
              <select
                aria-label="Payment method"
                value={payMethod}
                onChange={(e) =>
                  setPayMethod(
                    e.target.value as "cash" | "upi" | "card_pos" | "bank_transfer"
                  )
                }
                className="h-9 rounded-md border border-input bg-card px-2.5 text-xs"
              >
                <option value="upi">UPI</option>
                <option value="cash">Cash</option>
                <option value="card_pos">Card POS</option>
                <option value="bank_transfer">Bank Transfer</option>
              </select>
            </div>

            <div className="space-y-2.5">
              {(invoicesQuery.data ?? []).map((inv) => {
                const due = subtractMoney(inv.total_amount, inv.paid_amount);
                return (
                  <div
                    key={inv.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm"
                  >
                    <div>
                      <p className="font-semibold tabular-nums">{inv.invoice_number}</p>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        Total: ₹{inv.total_amount} · Paid: ₹{inv.paid_amount} · Due: ₹
                        {due}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusPill
                        tone={inv.status === "paid" ? "stable" : "warning"}
                        label={inv.status}
                      />
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setReceiptInvoice(inv)}
                      >
                        Receipt
                      </Button>
                      <PdfExportButton
                        label="PDF"
                        variant="outline"
                        onExport={() => {
                          const pt = patients.find((p) => p.id === inv.patient_id);
                          return exportInvoiceReceiptPdf({
                            invoice: inv,
                            patientName: pt?.full_name ?? patientNameById.get(inv.patient_id) ?? inv.patient_id,
                            patientMrn: pt?.mrn,
                            portalLabel: "Receptionist & Front Desk",
                          });
                        }}
                      />
                      {inv.status !== "paid" && parsePaise(due) > 0 && (
                        <AlertDialog>
                          <AlertDialogTrigger
                            render={
                              <Button type="button" size="sm" variant="outline">
                                Record ₹{due} ({payMethod.toUpperCase()})
                              </Button>
                            }
                          />
                          <AlertDialogContent
                            title={`Record payment for ${inv.invoice_number}?`}
                            description={`Confirm settlement of ₹${due} via ${payMethod.toUpperCase()}.`}
                            confirmLabel="Confirm Payment"
                            onConfirm={() =>
                              paymentMutation.mutate({ id: inv.id, amount: due })
                            }
                          />
                        </AlertDialog>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        <Dialog
          open={Boolean(receiptInvoice)}
          onOpenChange={(open) => {
            if (!open) setReceiptInvoice(null);
          }}
        >
          <DialogContent
            title={`Payment Receipt — ${receiptInvoice?.invoice_number ?? ""}`}
            description="Official hospital billing receipt summary."
          >
            {receiptInvoice && (
              <div className="space-y-3 text-sm tabular-nums">
                <p>
                  Patient:{" "}
                  <strong>
                    {patientNameById.get(receiptInvoice.patient_id) ??
                      receiptInvoice.patient_id}
                  </strong>
                </p>
                <p>Subtotal: ₹{receiptInvoice.subtotal}</p>
                <p>Tax: ₹{receiptInvoice.tax_amount}</p>
                <p>Total Billed: ₹{receiptInvoice.total_amount}</p>
                <p>Amount Paid: ₹{receiptInvoice.paid_amount}</p>
                <StatusPill
                  tone={receiptInvoice.status === "paid" ? "stable" : "warning"}
                  label={receiptInvoice.status}
                />
                <div className="print:hidden flex flex-wrap justify-end gap-2 pt-2">
                  <PdfExportButton
                    label="Export Receipt PDF"
                    variant="default"
                    onExport={() => {
                      const pt = patients.find((p) => p.id === receiptInvoice.patient_id);
                      return exportInvoiceReceiptPdf({
                        invoice: receiptInvoice,
                        patientName:
                          pt?.full_name ??
                          patientNameById.get(receiptInvoice.patient_id) ??
                          receiptInvoice.patient_id,
                        patientMrn: pt?.mrn,
                        portalLabel: "Receptionist & Front Desk",
                      });
                    }}
                  />
                  <Button type="button" size="sm" variant="outline" onClick={() => window.print()}>
                    <Printer className="size-3.5" aria-hidden="true" />
                    <span>Print Receipt</span>
                  </Button>
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </>
    );
  }

  // Overview page
  const frontDeskModules = [
    {
      href: "/receptionist/patients",
      title: "Patients & EMR",
      desc: "Register new patients with unique MRN & search hospital directory.",
      icon: Users,
    },
    {
      href: "/receptionist/appointments",
      title: "Appointments",
      desc: "Schedule date/time consultation slots and cancel safely.",
      icon: CalendarClock,
    },
    {
      href: "/receptionist/queue",
      title: "Waiting Queue",
      desc: "Issue live clinic tokens and monitor waiting patients.",
      icon: ListOrdered,
    },
    {
      href: "/receptionist/beds",
      title: "Wards & Beds",
      desc: "Inspect ward availability and admit patients to open beds.",
      icon: Building2,
    },
    {
      href: "/receptionist/billing",
      title: "Billing & Invoices",
      desc: "Issue itemized invoices, accept UPI/cash, and print receipts.",
      icon: FileText,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader>
            <CardDescription>Registered Patients</CardDescription>
            <CardTitle className="text-2xl tabular-nums">{patients.length}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Scheduled Appointments</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {(appointmentsQuery.data ?? []).filter((a) => a.status === "scheduled").length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Today&apos;s Queue Tokens</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {(queueQuery.data ?? []).length}
            </CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Available Beds / Invoices</CardDescription>
            <CardTitle className="text-2xl tabular-nums">
              {availableBeds.length} / {(invoicesQuery.data ?? []).length}
            </CardTitle>
          </CardHeader>
        </Card>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {frontDeskModules.map((mod) => {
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
