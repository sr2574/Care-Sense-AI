import { PortalGate } from "@/components/layout/portal-gate";
import { DoctorWorkspace } from "@/features/hms/doctor-workspace";

export default function DoctorMriLabPage() {
  return (
    <PortalGate requiredRole="doctor" sectionTitle="Brain Tumour AI Lab">
      <DoctorWorkspace section="mri-lab" />
    </PortalGate>
  );
}
