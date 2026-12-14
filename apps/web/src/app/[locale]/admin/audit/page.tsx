import { PortalGate } from "@/components/layout/portal-gate";
import { AdminWorkspace } from "@/features/hms/admin-workspace";

export default function AdminAuditPage() {
  return (
    <PortalGate requiredRole="admin" sectionTitle="Audit Logs">
      <AdminWorkspace section="audit" />
    </PortalGate>
  );
}
