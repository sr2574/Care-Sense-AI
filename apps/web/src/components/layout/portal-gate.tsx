"use client";

import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";

import { AppShell } from "@/components/layout/app-shell";
import { StatusPill } from "@/components/shared/status-pill";
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiRequest, type UserProfile, type UserRole } from "@/lib/api-client";

export function PortalGate({
  requiredRole,
  sectionTitle,
  children,
}: {
  requiredRole: UserRole;
  sectionTitle?: string;
  children?: React.ReactNode;
}) {
  const tRoles = useTranslations("roles");

  const { data: user } = useQuery({
    queryKey: ["workspace", "me", requiredRole],
    queryFn: () =>
      apiRequest<UserProfile>("/auth/me", { role: requiredRole }),
  });

  return (
    <AppShell role={requiredRole} userName={user?.full_name}>
      <div className="space-y-6">
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>
                {sectionTitle ? `${tRoles(requiredRole)} · ${sectionTitle}` : tRoles(requiredRole)}
              </CardTitle>
              <CardDescription>
                Open Workspace Mode — Instant Role Access (Zero Login Wall)
              </CardDescription>
            </div>
            <StatusPill tone="stable" label="All Modules Connected" />
          </CardHeader>
        </Card>
        {children}
      </div>
    </AppShell>
  );
}
