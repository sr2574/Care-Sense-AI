import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistQueuePage() {
  return (
    <PortalGate requiredRole="receptionist" sectionTitle="Waiting Queue">
      <ReceptionistWorkspace section="queue" />
    </PortalGate>
  );
}
