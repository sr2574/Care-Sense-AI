import { PortalGate } from "@/components/layout/portal-gate";
import { AdminWorkspace } from "@/features/hms/admin-workspace";

export default function AdminPortalPage() {
  return (
    <PortalGate requiredRole="admin">
      <AdminWorkspace />
    </PortalGate>
  );
}
