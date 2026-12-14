"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Search, Users } from "lucide-react";

import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDebounce } from "@/hooks/use-debounce";
import { useRouter } from "@/i18n/navigation";
import { apiRequest, type UserRole } from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";

interface PatientQuickHit {
  id: string;
  mrn: string;
  full_name: string;
  phone: string;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  role: UserRole;
  onSelectPatient?: (patientId: string) => void;
}

const PORTAL_LINKS: Array<{
  label: string;
  description: string;
  href: string;
}> = [
  {
    label: "Doctor Clinical Command",
    description: "EMR, SOAP notes, Brain MRI Lab, and post-op recovery alerts",
    href: "/doctor",
  },
  {
    label: "Receptionist Front Desk",
    description: "Registration, slot booking, token queue, beds, and billing",
    href: "/receptionist",
  },
  {
    label: "Patient Care Portal",
    description: "Daily check-ins, prescriptions, care tasks, and voice assistant",
    href: "/patient",
  },
  {
    label: "Hospital Administrator",
    description: "Departments, staff directory, AI governance, and audit trail",
    href: "/admin",
  },
  {
    label: "CARE-SENSE AI Home",
    description: "Platform overview and Care Continuum visual",
    href: "/",
  },
];

export function CommandPalette({
  open,
  onOpenChange,
  role,
  onSelectPatient,
}: CommandPaletteProps) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const debouncedQuery = useDebounce(query.trim(), 220);

  const canSearchPatients = role !== "patient";

  const patientSearchQuery = useQuery({
    queryKey: [...queryKeys.hms(role).patients(debouncedQuery), "cmdk"],
    queryFn: ({ signal }) => {
      const qs = debouncedQuery
        ? `?q=${encodeURIComponent(debouncedQuery)}`
        : "";
      return apiRequest<PatientQuickHit[]>(`/patients${qs}`, {
        role,
        signal,
      });
    },
    enabled: open && canSearchPatients,
  });

  React.useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  const filteredPortals = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return PORTAL_LINKS;
    return PORTAL_LINKS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
    );
  }, [query]);

  const patients = (patientSearchQuery.data ?? []).slice(0, 6);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title="Quick Navigation & Search"
        description="Jump to any portal or locate a registered patient record (Ctrl+K / Cmd+K)."
        className="max-w-xl"
      >
        <div className="space-y-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-3 left-3 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              aria-label="Search portals or patients"
              placeholder={
                canSearchPatients
                  ? "Search portals, patient name, or MRN..."
                  : "Search portals..."
              }
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="pl-9"
            />
          </div>

          {canSearchPatients && (
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                Registered Patients
              </p>
              {patientSearchQuery.isPending ? (
                <p className="text-xs text-muted-foreground">Searching records...</p>
              ) : patients.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No matching patients found.
                </p>
              ) : (
                <ul className="space-y-1">
                  {patients.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => {
                          onOpenChange(false);
                          if (onSelectPatient) {
                            onSelectPatient(p.id);
                          } else {
                            router.push(
                              role === "receptionist"
                                ? "/receptionist/patients"
                                : `/doctor/patients?patientId=${encodeURIComponent(p.id)}`
                            );
                          }
                        }}
                        className="flex min-h-11 w-full items-center justify-between rounded-md border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                      >
                        <span className="flex items-center gap-2">
                          <Users
                            className="size-4 text-primary"
                            aria-hidden="true"
                          />
                          <span className="font-medium">{p.full_name}</span>
                          <span className="font-mono text-xs text-muted-foreground">
                            {p.mrn}
                          </span>
                        </span>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {p.phone}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Workspaces
            </p>
            <ul className="space-y-1">
              {filteredPortals.map((portal) => (
                <li key={portal.href}>
                  <button
                    type="button"
                    onClick={() => {
                      onOpenChange(false);
                      router.push(portal.href);
                    }}
                    className="flex min-h-11 w-full items-center justify-between rounded-md border bg-background px-3 py-2 text-left text-sm transition-colors hover:bg-muted"
                  >
                    <div>
                      <p className="font-medium">{portal.label}</p>
                      <p className="text-xs text-muted-foreground">
                        {portal.description}
                      </p>
                    </div>
                    <ArrowRight
                      className="size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
