import { redirect } from "@/i18n/navigation";

export default async function RegisterRemovedRedirect({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect({ href: "/patient", locale });
}
