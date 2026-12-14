import { PortalGate } from "@/components/layout/portal-gate";
import { AdminWorkspace } from "@/features/hms/admin-workspace";

export default function AdminBedsPage() {
  return (
    <PortalGate requiredRole="admin" sectionTitle="Wards & Beds">
      <AdminWorkspace section="beds" />
    </PortalGate>
  );
}
