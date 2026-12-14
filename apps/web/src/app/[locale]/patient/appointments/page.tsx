import { getTranslations } from "next-intl/server";

import { PortalGate } from "@/components/layout/portal-gate";
import { PatientWorkspace } from "@/features/hms/patient-workspace";

export default async function PatientAppointmentsPage() {
  const tNav = await getTranslations("nav");
  return (
    <PortalGate requiredRole="patient" sectionTitle={tNav("appointments")}>
      <PatientWorkspace section="appointments" />
    </PortalGate>
  );
}
