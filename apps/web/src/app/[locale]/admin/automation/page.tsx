import { PortalGate } from "@/components/layout/portal-gate";
import { AdminWorkspace } from "@/features/hms/admin-workspace";

export default function AdminAutomationPage() {
  return (
    <PortalGate requiredRole="admin" sectionTitle="Automation & AI Policy">
      <AdminWorkspace section="automation" />
    </PortalGate>
  );
}
