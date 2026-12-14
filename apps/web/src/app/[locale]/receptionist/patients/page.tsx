import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistPatientsPage() {
  return (
    <PortalGate requiredRole="receptionist" sectionTitle="Patients & Registration">
      <ReceptionistWorkspace section="patients" />
    </PortalGate>
  );
}
