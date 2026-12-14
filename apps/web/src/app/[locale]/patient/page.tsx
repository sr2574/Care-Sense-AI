import { PortalGate } from "@/components/layout/portal-gate";
import { PatientWorkspace } from "@/features/hms/patient-workspace";

export default function PatientPortalPage() {
  return (
    <PortalGate requiredRole="patient">
      <PatientWorkspace />
    </PortalGate>
  );
}
