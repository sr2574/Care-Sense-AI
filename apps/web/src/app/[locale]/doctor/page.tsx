import { PortalGate } from "@/components/layout/portal-gate";
import { DoctorWorkspace } from "@/features/hms/doctor-workspace";

export default function DoctorPortalPage() {
  return (
    <PortalGate requiredRole="doctor">
      <DoctorWorkspace />
    </PortalGate>
  );
}
