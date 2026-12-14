import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistBedsPage() {
  return (
    <PortalGate requiredRole="receptionist" sectionTitle="Wards & Beds">
      <ReceptionistWorkspace section="beds" />
    </PortalGate>
  );
}
