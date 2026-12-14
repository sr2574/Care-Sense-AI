import { PortalGate } from "@/components/layout/portal-gate";
import { DoctorWorkspace } from "@/features/hms/doctor-workspace";

export default function DoctorRecoveryPage() {
  return (
    <PortalGate requiredRole="doctor" sectionTitle="Recovery Command">
      <DoctorWorkspace section="recovery" />
    </PortalGate>
  );
}
