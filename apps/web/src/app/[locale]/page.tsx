import { getTranslations } from "next-intl/server";

import { ReferenceLanding } from "@/components/landing/reference-landing";

export default async function HomePage() {
  const tCommon = await getTranslations("common");
  const tRoles = await getTranslations("roles");

  return (
    <ReferenceLanding
      brandName={tCommon("brandName")}
      researchNotice={tCommon("researchNotice")}
      roleLabels={{
        admin: tRoles("admin"),
        doctor: tRoles("doctor"),
        receptionist: tRoles("receptionist"),
        patient: tRoles("patient"),
      }}
    />
  );
}
