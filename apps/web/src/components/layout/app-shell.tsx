"use client";

import * as React from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  Bell,
  Building2,
  CalendarClock,
  CheckCheck,
  ClipboardList,
  FileText,
  Globe,
  LayoutDashboard,
  ListOrdered,
  Menu,
  Moon,
  Palette,
  PhoneCall,
  ScanSearch,
  Search,
  ShieldAlert,
  Sparkles,
  Stethoscope,
  Sun,
  Users,
} from "lucide-react";
import { useLocale, useTranslations } from "next-intl";

import { CommandPalette } from "@/components/layout/command-palette";
import { type ThemePalette, useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { Link, usePathname, useRouter } from "@/i18n/navigation";
import {
  apiRequest,
  type SupportedLocale,
  type UserRole,
} from "@/lib/api-client";
import { queryKeys } from "@/lib/query-keys";
import { cn } from "@/lib/utils";

interface NavItem {
  key: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
}

const ROLE_NAV_ITEMS: Record<UserRole, NavItem[]> = {
  admin: [
    { key: "overview", href: "/admin", icon: LayoutDashboard },
    { key: "departments", href: "/admin/departments", icon: Building2 },
    { key: "beds", href: "/admin/beds", icon: ClipboardList },
    { key: "automation", href: "/admin/automation", icon: Sparkles },
    { key: "audit", href: "/admin/audit", icon: ShieldAlert },
  ],
  doctor: [
    { key: "overview", href: "/doctor", icon: LayoutDashboard },
    { key: "patients", href: "/doctor/patients", icon: Users },
    { key: "mriLab", href: "/doctor/mri-lab", icon: ScanSearch },
    { key: "recovery", href: "/doctor/recovery", icon: Activity },
    { key: "carePlans", href: "/doctor/care-plans", icon: Stethoscope },
  ],
  receptionist: [
    { key: "overview", href: "/receptionist", icon: LayoutDashboard },
    { key: "patients", href: "/receptionist/patients", icon: Users },
    { key: "appointments", href: "/receptionist/appointments", icon: CalendarClock },
    { key: "queue", href: "/receptionist/queue", icon: ListOrdered },
    { key: "beds", href: "/receptionist/beds", icon: Building2 },
    { key: "billing", href: "/receptionist/billing", icon: FileText },
  ],
  patient: [
    { key: "overview", href: "/patient", icon: LayoutDashboard },
    { key: "myRecovery", href: "/patient/recovery", icon: Activity },
    { key: "myCarePlan", href: "/patient/care-plan", icon: ClipboardList },
    { key: "appointments", href: "/patient/appointments", icon: CalendarClock },
    { key: "assistant", href: "/patient/assistant", icon: PhoneCall },
  ],
};

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  hi: "हिन्दी",
  bn: "বাংলা",
};

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  severity: string;
  is_read: boolean;
  created_at: string;
}

interface AppShellProps {
  role: UserRole;
  userName?: string;
  onSelectPatient?: (patientId: string) => void;
  children: React.ReactNode;
}

export function AppShell({
  role,
  userName,
  onSelectPatient,
  children,
}: AppShellProps) {
  const tCommon = useTranslations("common");
  const tNav = useTranslations("nav");
  const tRoles = useTranslations("roles");
  const locale = useLocale() as SupportedLocale;
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { resolvedTheme, palette, mounted, setTheme, setPalette } = useTheme();

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [emergencyOpen, setEmergencyOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);

  const navItems = ROLE_NAV_ITEMS[role];

  const notifQuery = useQuery({
    queryKey: queryKeys.notifications(role),
    queryFn: ({ signal }) =>
      apiRequest<{ unread_count: number; items: NotificationItem[] }>(
        "/notifications",
        { role, signal }
      ),
    retry: false,
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiRequest(`/notifications/${id}/read`, { method: "PATCH", role }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications(role) }),
  });

  const markAllMutation = useMutation({
    mutationFn: () =>
      apiRequest("/notifications/mark-all-read", { method: "POST", role }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: queryKeys.notifications(role) }),
  });

  const unreadCount = notifQuery.data?.unread_count ?? 0;
  const notifications = notifQuery.data?.items ?? [];

  const isNavItemActive = (href: string) => pathname === href;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <a
        href="#main-content"
        className="print:hidden sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-primary focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:text-primary-foreground"
      >
        {tCommon("skipToMain")}
      </a>

      <div className="print:hidden border-b bg-muted/60 px-4 py-1.5 text-center text-xs text-muted-foreground">
        {tCommon("researchNotice")}
      </div>

      <div className="flex min-h-[calc(100vh-2rem)]">
        <aside
          aria-label="Primary portal navigation"
          className="print:hidden hidden w-64 shrink-0 flex-col border-r bg-sidebar text-sidebar-foreground md:flex"
        >
          <div className="border-b px-5 py-4">
            <Link href="/" className="block font-semibold tracking-tight">
              {tCommon("brandName")}
            </Link>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {tRoles(role)}
            </p>
          </div>

          <nav className="flex-1 space-y-1 p-3">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = isNavItemActive(item.href);
              return (
                <Link
                  key={item.key}
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                    isActive
                      ? "bg-accent text-accent-foreground"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden="true" />
                  <span>{tNav(item.key)}</span>
                </Link>
              );
            })}
          </nav>

          <div className="border-t p-3">
            <Button
              type="button"
              variant="outline"
              size="touch"
              className="w-full justify-start border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50"
              onClick={() => setEmergencyOpen(true)}
            >
              <PhoneCall className="size-4" aria-hidden="true" />
              <span>{tCommon("emergencyButton")}</span>
            </Button>
          </div>
        </aside>

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent
            side="left"
            title={tCommon("brandName")}
            description={tRoles(role)}
            closeLabel={tCommon("close")}
          >
            <nav className="space-y-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = isNavItemActive(item.href);
                return (
                  <Link
                    key={item.key}
                    href={item.href}
                    onClick={() => setMobileNavOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-accent text-accent-foreground"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    )}
                  >
                    <Icon className="size-4 shrink-0" aria-hidden="true" />
                    <span>{tNav(item.key)}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="mt-6 border-t pt-4">
              <Button
                type="button"
                variant="outline"
                size="touch"
                className="w-full justify-start border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50"
                onClick={() => {
                  setMobileNavOpen(false);
                  setEmergencyOpen(true);
                }}
              >
                <PhoneCall className="size-4" aria-hidden="true" />
                <span>{tCommon("emergencyButton")}</span>
              </Button>
            </div>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="print:hidden sticky top-0 z-20 flex flex-wrap items-center justify-between gap-3 border-b bg-card/95 px-4 py-3 backdrop-blur-xs sm:px-6">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="md:hidden"
                aria-label="Open navigation menu"
                onClick={() => setMobileNavOpen(true)}
              >
                <Menu />
              </Button>
              <span className="text-sm font-medium text-muted-foreground">
                {tRoles(role)}
                {userName ? ` · ${userName}` : ""}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {role !== "patient" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Quick search and navigation"
                  onClick={() => setCommandOpen(true)}
                  className="min-h-9 gap-2 text-xs text-muted-foreground"
                >
                  <Search className="size-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Search</span>
                  <kbd className="hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] sm:inline">
                    Ctrl+K
                  </kbd>
                </Button>
              )}

              <label className="sr-only" htmlFor="role-switcher">
                Switch workspace role
              </label>
              <select
                id="role-switcher"
                value={role}
                onChange={(e) => {
                  const nextRole = e.target.value as UserRole;
                  router.push(`/${nextRole}`);
                }}
                className={cn(
                  "h-9 rounded-md border bg-background px-2.5 text-xs font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring",
                  role === "patient" && "text-muted-foreground"
                )}
              >
                <option value="admin">{tRoles("admin")}</option>
                <option value="doctor">{tRoles("doctor")}</option>
                <option value="receptionist">{tRoles("receptionist")}</option>
                <option value="patient">{tRoles("patient")}</option>
              </select>

              <label className="sr-only" htmlFor="locale-switcher">
                {tCommon("language")}
              </label>
              <div className="flex items-center gap-1 rounded-md border bg-background px-2">
                <Globe
                  className="size-3.5 text-muted-foreground"
                  aria-hidden="true"
                />
                <select
                  id="locale-switcher"
                  value={locale}
                  onChange={(e) =>
                    router.replace(pathname, {
                      locale: e.target.value as SupportedLocale,
                    })
                  }
                  className="h-9 bg-transparent text-xs font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring"
                >
                  {(Object.keys(LOCALE_LABELS) as SupportedLocale[]).map(
                    (loc) => (
                      <option key={loc} value={loc}>
                        {LOCALE_LABELS[loc]}
                      </option>
                    )
                  )}
                </select>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => setNotifOpen(true)}
              >
                <Bell className="size-4" aria-hidden="true" />
                <span className="tabular-nums">{unreadCount}</span>
              </Button>

              <label className="sr-only" htmlFor="palette-switcher">
                Design theme palette
              </label>
              <div className="hidden items-center gap-1 rounded-md border bg-background px-2 sm:flex">
                <Palette
                  className="size-3.5 text-primary"
                  aria-hidden="true"
                />
                <select
                  id="palette-switcher"
                  value={mounted ? palette : "clinical-teal"}
                  onChange={(e) =>
                    setPalette(e.target.value as ThemePalette)
                  }
                  className="h-9 bg-transparent text-xs font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <option value="clinical-teal">Clinical Teal</option>
                  <option value="modern-minimal">Modern Minimal</option>
                  <option value="sage-garden">Sage Garden</option>
                  <option value="vercel">Vercel</option>
                </select>
              </div>

              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9"
                aria-label={tCommon("theme")}
                onClick={() =>
                  setTheme(resolvedTheme === "dark" ? "light" : "dark")
                }
              >
                {!mounted ? (
                  <Sun className="opacity-50" aria-hidden="true" />
                ) : resolvedTheme === "dark" ? (
                  <Sun aria-hidden="true" />
                ) : (
                  <Moon aria-hidden="true" />
                )}
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                className="min-h-9 md:hidden"
                aria-label={tCommon("emergencyButton")}
                onClick={() => setEmergencyOpen(true)}
              >
                <PhoneCall className="size-4" aria-hidden="true" />
              </Button>
            </div>
          </header>

          <main id="main-content" className="flex-1 p-4 sm:p-6">
            {children}
          </main>
        </div>
      </div>

      <Sheet open={notifOpen} onOpenChange={setNotifOpen}>
        <SheetContent
          side="right"
          title={`Notification Centre (${unreadCount} unread)`}
          description="Clinical alerts, MRI job updates, and scheduled care notifications."
          closeLabel={tCommon("close")}
        >
          <div className="space-y-3">
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={markAllMutation.isPending || unreadCount === 0}
                onClick={() => markAllMutation.mutate()}
              >
                <CheckCheck className="size-3.5" aria-hidden="true" />
                <span>Mark all read</span>
              </Button>
            </div>
            {notifications.length === 0 ? (
              <p className="rounded-md border border-dashed p-4 text-xs text-muted-foreground">
                No notifications yet.
              </p>
            ) : (
              <div className="space-y-2">
                {notifications.map((n) => (
                  <div
                    key={n.id}
                    className={cn(
                      "flex items-start justify-between gap-2 rounded-md border bg-card p-3 text-xs",
                      !n.is_read && "border-primary/50"
                    )}
                  >
                    <div className="space-y-1">
                      <p className="font-semibold">{n.title}</p>
                      <p className="text-muted-foreground">{n.body}</p>
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        {new Date(n.created_at).toLocaleString()}
                      </p>
                    </div>
                    {!n.is_read && (
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => markReadMutation.mutate(n.id)}
                      >
                        Read
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </SheetContent>
      </Sheet>

      <Dialog open={emergencyOpen} onOpenChange={setEmergencyOpen}>
        <DialogContent
          title={tCommon("emergencyTitle")}
          closeLabel={tCommon("close")}
        >
          <div className="space-y-4">
            <p className="text-sm text-foreground">{tCommon("emergencyBody")}</p>
            <div className="rounded-md border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-900 dark:border-red-900 dark:bg-red-950/60 dark:text-red-200">
              {tCommon("emergencyNumbers")}
            </div>
            <div className="flex justify-end">
              <Button type="button" onClick={() => setEmergencyOpen(false)}>
                {tCommon("close")}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      <CommandPalette
        open={commandOpen}
        onOpenChange={setCommandOpen}
        role={role}
        onSelectPatient={onSelectPatient}
      />
    </div>
  );
}
