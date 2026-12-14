import { PortalGate } from "@/components/layout/portal-gate";
import { DoctorWorkspace } from "@/features/hms/doctor-workspace";

export default function DoctorCarePlansPage() {
  return (
    <PortalGate requiredRole="doctor" sectionTitle="Care Plans">
      <DoctorWorkspace section="care-plans" />
    </PortalGate>
  );
}
