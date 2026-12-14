import {
  Activity,
  Globe,
  ShieldCheck,
  Users,
} from "lucide-react";
import { getTranslations } from "next-intl/server";

import { InteractiveHero } from "@/components/landing/interactive-hero";
import { PortalBento } from "@/components/landing/portal-bento";
import { SpotlightCard } from "@/components/landing/spotlight-card";
import { ThemeStudio } from "@/components/landing/theme-studio";
import { StatusPill } from "@/components/shared/status-pill";
import {
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { CareContinuumSection } from "@/components/webgl/care-continuum-section";
import { Link } from "@/i18n/navigation";

export default async function HomePage() {
  const tCommon = await getTranslations("common");
  const tHome = await getTranslations("home");
  const tRoles = await getTranslations("roles");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <div className="border-b bg-muted/60 px-4 py-1.5 text-center text-xs text-muted-foreground">
        {tCommon("researchNotice")}
      </div>

      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-3.5">
          <div className="flex items-center gap-3">
            <span className="text-lg font-semibold tracking-tight">
              {tCommon("brandName")}
            </span>
            <StatusPill tone="stable" label="Open Workspace Mode" />
          </div>

          <nav aria-label="Language and theme switcher" className="flex items-center gap-3">
            <div className="flex items-center gap-1.5 rounded-md border bg-card px-2.5 py-1 text-xs text-muted-foreground">
              <Globe className="size-3.5" aria-hidden="true" />
              <Link href="/" locale="en" className="hover:text-foreground">
                EN
              </Link>
              <span>/</span>
              <Link href="/" locale="hi" className="hover:text-foreground">
                हिन्दी
              </Link>
              <span>/</span>
              <Link href="/" locale="bn" className="hover:text-foreground">
                বাংলা
              </Link>
            </div>
            <Link
              href="/doctor"
              className="inline-flex h-9 items-center rounded-md bg-primary px-3.5 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
            >
              {tRoles("doctor")}
            </Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-6 py-8 sm:py-10">
        <InteractiveHero
          eyebrow={tHome("heroEyebrow")}
          title={tHome("heroTitle")}
          description={tHome("heroDescription")}
          doctorCta={tHome("enterPortal")}
          patientCta={tHome("createPatient")}
        />

        <ThemeStudio />

        <PortalBento
          roleLabels={{
            doctor: tRoles("doctor"),
            patient: tRoles("patient"),
            receptionist: tRoles("receptionist"),
            admin: tRoles("admin"),
          }}
        />

        <CareContinuumSection />

        <section aria-labelledby="pillars-heading" className="mt-12 space-y-4">
          <h2 id="pillars-heading" className="text-lg font-semibold">
            {tHome("pillarsTitle")}
          </h2>

          <div className="grid gap-4 md:grid-cols-3">
            <SpotlightCard>
              <CardHeader>
                <Users className="size-5 text-primary" aria-hidden="true" />
                <CardTitle className="mt-2">{tHome("pillar1Title")}</CardTitle>
                <CardDescription>{tHome("pillar1Body")}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Admin · Doctor · Receptionist · Patient
              </CardContent>
            </SpotlightCard>

            <SpotlightCard>
              <CardHeader>
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                <CardTitle className="mt-2">{tHome("pillar2Title")}</CardTitle>
                <CardDescription>{tHome("pillar2Body")}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                Clinician Sign-off · Audit Trail
              </CardContent>
            </SpotlightCard>

            <SpotlightCard>
              <CardHeader>
                <Activity className="size-5 text-primary" aria-hidden="true" />
                <CardTitle className="mt-2">{tHome("pillar3Title")}</CardTitle>
                <CardDescription>{tHome("pillar3Body")}</CardDescription>
              </CardHeader>
              <CardContent className="text-xs text-muted-foreground">
                English · हिन्दी · বাংলা
              </CardContent>
            </SpotlightCard>
          </div>
        </section>
      </main>
    </div>
  );
}
