import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistPortalPage() {
  return (
    <PortalGate requiredRole="receptionist">
      <ReceptionistWorkspace />
    </PortalGate>
  );
}
