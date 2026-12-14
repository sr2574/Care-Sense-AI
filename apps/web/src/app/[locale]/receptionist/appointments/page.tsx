import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistAppointmentsPage() {
  return (
    <PortalGate requiredRole="receptionist" sectionTitle="Appointments">
      <ReceptionistWorkspace section="appointments" />
    </PortalGate>
  );
}
