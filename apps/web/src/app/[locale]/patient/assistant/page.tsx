import { getTranslations } from "next-intl/server";

import { PortalGate } from "@/components/layout/portal-gate";
import { PatientWorkspace } from "@/features/hms/patient-workspace";

export default async function PatientAssistantPage() {
  const tNav = await getTranslations("nav");
  return (
    <PortalGate requiredRole="patient" sectionTitle={tNav("assistant")}>
      <PatientWorkspace section="assistant" />
    </PortalGate>
  );
}
