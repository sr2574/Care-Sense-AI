import { getTranslations } from "next-intl/server";

import { PortalGate } from "@/components/layout/portal-gate";
import { PatientWorkspace } from "@/features/hms/patient-workspace";

export default async function PatientCarePlanPage() {
  const tNav = await getTranslations("nav");
  return (
    <PortalGate requiredRole="patient" sectionTitle={tNav("myCarePlan")}>
      <PatientWorkspace section="care-plan" />
    </PortalGate>
  );
}
