import { PortalGate } from "@/components/layout/portal-gate";
import { DoctorWorkspace } from "@/features/hms/doctor-workspace";

export default function DoctorPatientsPage() {
  return (
    <PortalGate requiredRole="doctor" sectionTitle="Patients & EMR">
      <DoctorWorkspace section="patients" />
    </PortalGate>
  );
}
