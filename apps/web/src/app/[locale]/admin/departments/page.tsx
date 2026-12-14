import { PortalGate } from "@/components/layout/portal-gate";
import { AdminWorkspace } from "@/features/hms/admin-workspace";

export default function AdminDepartmentsPage() {
  return (
    <PortalGate requiredRole="admin" sectionTitle="Departments & Staff">
      <AdminWorkspace section="departments" />
    </PortalGate>
  );
}
