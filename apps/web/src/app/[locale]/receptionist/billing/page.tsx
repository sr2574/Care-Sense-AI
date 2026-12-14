import { PortalGate } from "@/components/layout/portal-gate";
import { ReceptionistWorkspace } from "@/features/hms/receptionist-workspace";

export default function ReceptionistBillingPage() {
  return (
    <PortalGate requiredRole="receptionist" sectionTitle="Billing & Invoices">
      <ReceptionistWorkspace section="billing" />
    </PortalGate>
  );
}
