"use client";

import * as React from "react";
import Image from "next/image";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  Bell,
  Building2,
  CalendarClock,
  CheckCheck,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FileText,
  Globe,
  LayoutDashboard,
  ListOrdered,
  Menu,
  Moon,
  Palette,
  PanelLeftClose,
  PanelLeftOpen,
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
import { PwaInstallButton } from "@/components/pwa-install-button";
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

interface NavGroup {
  id: string;
  title: string;
  items: NavItem[];
}

const ROLE_NAV_GROUPS: Record<UserRole, NavGroup[]> = {
  admin: [
    {
      id: "overview",
      title: "Overview",
      items: [{ key: "overview", href: "/admin", icon: LayoutDashboard }],
    },
    {
      id: "hospital",
      title: "Hospital Management",
      items: [
        { key: "departments", href: "/admin/departments", icon: Building2 },
        { key: "beds", href: "/admin/beds", icon: ClipboardList },
      ],
    },
    {
      id: "governance",
      title: "Analytics & Governance",
      items: [
        { key: "automation", href: "/admin/automation", icon: Sparkles },
        { key: "audit", href: "/admin/audit", icon: ShieldAlert },
      ],
    },
  ],
  doctor: [
    {
      id: "overview",
      title: "Overview",
      items: [{ key: "overview", href: "/doctor", icon: LayoutDashboard }],
    },
    {
      id: "patients",
      title: "Patient Management",
      items: [{ key: "patients", href: "/doctor/patients", icon: Users }],
    },
    {
      id: "intelligence",
      title: "AI Clinical Intelligence",
      items: [
        { key: "mriLab", href: "/doctor/mri-lab", icon: ScanSearch },
        { key: "recovery", href: "/doctor/recovery", icon: Activity },
        { key: "carePlans", href: "/doctor/care-plans", icon: Stethoscope },
      ],
    },
  ],
  receptionist: [
    {
      id: "overview",
      title: "Overview",
      items: [{ key: "overview", href: "/receptionist", icon: LayoutDashboard }],
    },
    {
      id: "patients",
      title: "Patient Flow",
      items: [
        { key: "patients", href: "/receptionist/patients", icon: Users },
        { key: "appointments", href: "/receptionist/appointments", icon: CalendarClock },
        { key: "queue", href: "/receptionist/queue", icon: ListOrdered },
      ],
    },
    {
      id: "operations",
      title: "Hospital Operations",
      items: [
        { key: "beds", href: "/receptionist/beds", icon: Building2 },
        { key: "billing", href: "/receptionist/billing", icon: FileText },
      ],
    },
  ],
  patient: [
    {
      id: "overview",
      title: "Overview",
      items: [{ key: "overview", href: "/patient", icon: LayoutDashboard }],
    },
    {
      id: "care",
      title: "Recovery & Care",
      items: [
        { key: "myRecovery", href: "/patient/recovery", icon: Activity },
        { key: "myCarePlan", href: "/patient/care-plan", icon: ClipboardList },
        { key: "appointments", href: "/patient/appointments", icon: CalendarClock },
      ],
    },
    {
      id: "assistant",
      title: "Support & Assistant",
      items: [{ key: "assistant", href: "/patient/assistant", icon: PhoneCall }],
    },
  ],
};

const LOCALE_LABELS: Record<SupportedLocale, string> = {
  en: "English",
  hi: "हिन्दी",
  bn: "বাংলা",
};

function subscribeSidebarState(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener("caresense-sidebar-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("caresense-sidebar-change", callback);
  };
}

function getSidebarCollapsedSnapshot(): boolean {
  return window.localStorage.getItem("caresense-sidebar-collapsed") === "true";
}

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

  const collapsed = React.useSyncExternalStore(
    subscribeSidebarState,
    getSidebarCollapsedSnapshot,
    () => false
  );

  const toggleCollapsed = React.useCallback(() => {
    if (typeof window === "undefined") return;
    const next = !getSidebarCollapsedSnapshot();
    window.localStorage.setItem("caresense-sidebar-collapsed", String(next));
    window.dispatchEvent(new Event("caresense-sidebar-change"));
  }, []);

  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleCollapsed();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleCollapsed]);

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [emergencyOpen, setEmergencyOpen] = React.useState(false);
  const [notifOpen, setNotifOpen] = React.useState(false);
  const [commandOpen, setCommandOpen] = React.useState(false);
  const [closedGroups, setClosedGroups] = React.useState<Record<string, boolean>>({});

  const navGroups = ROLE_NAV_GROUPS[role];
  const activeItem = navGroups
    .flatMap((g) => g.items)
    .find((item) => item.href === pathname);

  const formattedDate = React.useSyncExternalStore(
    () => () => {},
    () =>
      new Intl.DateTimeFormat(locale === "bn" ? "bn-IN" : locale === "hi" ? "hi-IN" : "en-IN", {
        month: "short",
        day: "numeric",
        year: "numeric",
      }).format(new Date()),
    () => ""
  );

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

  return (
    <div className="min-h-screen overflow-x-clip bg-background bg-clinical-atmosphere text-foreground">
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
        <motion.aside
          aria-label="Primary portal navigation"
          initial={false}
          animate={{ width: collapsed ? 72 : 264 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="print:hidden hidden shrink-0 flex-col overflow-hidden border-r bg-sidebar text-sidebar-foreground md:flex"
        >
          <div className="flex h-16 items-center justify-between gap-2 border-b px-3.5">
            <Link
              href="/"
              className="flex min-w-0 items-center gap-2.5 font-semibold tracking-tight"
              title={tCommon("brandName")}
            >
              <Image
                src="/brand/caresense-mark.png"
                alt="CARE-SENSE AI logo"
                width={32}
                height={32}
                unoptimized
                className="size-8 shrink-0 rounded-lg bg-white object-contain p-0.5 shadow-xs"
              />
              {!collapsed && (
                <div className="min-w-0">
                  <span className="block truncate whitespace-nowrap">
                    {tCommon("brandName")}
                  </span>
                  <p className="mt-0.5 truncate text-xs font-normal text-muted-foreground whitespace-nowrap">
                    {tRoles(role)}
                  </p>
                </div>
              )}
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9 shrink-0"
              aria-label={collapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
              title={collapsed ? "Expand sidebar (Ctrl+B)" : "Collapse sidebar (Ctrl+B)"}
              onClick={toggleCollapsed}
            >
              {collapsed ? (
                <PanelLeftOpen className="size-4" aria-hidden="true" />
              ) : (
                <PanelLeftClose className="size-4" aria-hidden="true" />
              )}
            </Button>
          </div>

          <nav className="flex-1 space-y-3 overflow-y-auto p-2.5">
            {navGroups.map((group) => {
              const isGroupOpen = !closedGroups[group.id];
              return (
                <div key={group.id} className="space-y-1">
                  {!collapsed && (
                    <button
                      type="button"
                      onClick={() =>
                        setClosedGroups((prev) => ({
                          ...prev,
                          [group.id]: !prev[group.id],
                        }))
                      }
                      aria-expanded={isGroupOpen}
                      className="flex w-full items-center justify-between rounded px-2 py-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase hover:text-foreground"
                    >
                      <span className="truncate whitespace-nowrap">{group.title}</span>
                      <ChevronDown
                        className={cn(
                          "size-3.5 shrink-0 transition-transform",
                          !isGroupOpen && "-rotate-90"
                        )}
                        aria-hidden="true"
                      />
                    </button>
                  )}

                  <AnimatePresence initial={false}>
                    {(isGroupOpen || collapsed) && (
                      <motion.div
                        key="group-items"
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.16 }}
                        style={{ overflow: "hidden" }}
                        className="space-y-0.5"
                      >
                        {group.items.map((item) => {
                          const Icon = item.icon;
                          const isActive = pathname === item.href;
                          const label = tNav(item.key);
                          return (
                            <Link
                              key={item.key}
                              href={item.href}
                              title={collapsed ? label : undefined}
                              aria-label={collapsed ? label : undefined}
                              aria-current={isActive ? "page" : undefined}
                              className={cn(
                                "flex min-h-11 items-center gap-3 rounded-md px-3 py-2 text-sm font-medium whitespace-nowrap transition-colors",
                                collapsed && "justify-center px-0",
                                isActive
                                  ? "border border-primary/25 bg-accent text-accent-foreground shadow-2xs"
                                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
                              )}
                            >
                              <Icon className="size-4 shrink-0" aria-hidden="true" />
                              {!collapsed && <span className="truncate">{label}</span>}
                            </Link>
                          );
                        })}
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              );
            })}
          </nav>

          <div className="border-t p-2.5">
            <Button
              type="button"
              variant="outline"
              size="touch"
              title={collapsed ? tCommon("emergencyButton") : undefined}
              aria-label={tCommon("emergencyButton")}
              className={cn(
                "w-full border-red-200 text-red-700 hover:bg-red-50 dark:border-red-900 dark:text-red-300 dark:hover:bg-red-950/50",
                collapsed ? "justify-center px-0" : "justify-start"
              )}
              onClick={() => setEmergencyOpen(true)}
            >
              <PhoneCall className="size-4 shrink-0" aria-hidden="true" />
              {!collapsed && (
                <span className="truncate">{tCommon("emergencyButton")}</span>
              )}
            </Button>
          </div>
        </motion.aside>

        <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
          <SheetContent
            side="left"
            title={tCommon("brandName")}
            description={tRoles(role)}
            closeLabel={tCommon("close")}
          >
            <div className="space-y-5">
              {/* Mobile Domain / Portal Switcher */}
              <div className="space-y-2">
                <p className="px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                  Workspace Domain
                </p>
                <div className="grid grid-cols-2 gap-1.5">
                  {(["doctor", "patient", "receptionist", "admin"] as UserRole[]).map(
                    (r) => {
                      const active = r === role;
                      return (
                        <button
                          key={r}
                          type="button"
                          onClick={() => {
                            setMobileNavOpen(false);
                            router.push(`/${r}`);
                          }}
                          className={cn(
                            "flex min-h-10 items-center justify-center rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors",
                            active
                              ? "border-primary bg-primary text-primary-foreground shadow-xs"
                              : "bg-muted/40 text-foreground hover:bg-muted"
                          )}
                        >
                          <span className="truncate">{tRoles(r)}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>

              <nav className="space-y-4">
                {navGroups.map((group) => (
                  <div key={group.id} className="space-y-1">
                    <p className="px-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      {group.title}
                    </p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const isActive = pathname === item.href;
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
                  </div>
                ))}
              </nav>

              {/* Mobile Preferences: Language, Theme, Install & Emergency */}
              <div className="space-y-3 border-t pt-4">
                <div className="space-y-1.5">
                  <p className="px-1 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                    {tCommon("language")}
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(LOCALE_LABELS) as SupportedLocale[]).map(
                      (loc) => (
                        <button
                          key={loc}
                          type="button"
                          onClick={() => {
                            setMobileNavOpen(false);
                            router.replace(pathname, { locale: loc });
                          }}
                          className={cn(
                            "min-h-9 rounded-md border px-2 text-xs font-medium transition-colors",
                            locale === loc
                              ? "border-primary bg-primary/10 text-primary"
                              : "bg-background text-muted-foreground hover:bg-muted"
                          )}
                        >
                          {LOCALE_LABELS[loc]}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="min-h-9 flex-1 justify-start gap-2"
                    onClick={() =>
                      setTheme(resolvedTheme === "dark" ? "light" : "dark")
                    }
                  >
                    {mounted && resolvedTheme === "dark" ? (
                      <Sun className="size-4" aria-hidden="true" />
                    ) : (
                      <Moon className="size-4" aria-hidden="true" />
                    )}
                    <span>{tCommon("theme")}</span>
                  </Button>
                  <PwaInstallButton variant="footer" />
                </div>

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
            </div>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="print:hidden sticky top-0 z-20 flex h-14 items-center justify-between gap-2 border-b bg-card/95 px-3 backdrop-blur-xs sm:h-16 sm:px-6">
            <div className="flex min-w-0 flex-1 items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="icon"
                className="size-9 shrink-0 md:hidden"
                aria-label="Open navigation menu"
                onClick={() => setMobileNavOpen(true)}
              >
                <Menu className="size-4" />
              </Button>

              <Link
                href="/"
                className="shrink-0 md:hidden"
                aria-label={tCommon("brandName")}
              >
                <Image
                  src="/brand/caresense-mark.png"
                  alt="CARE-SENSE AI"
                  width={28}
                  height={28}
                  unoptimized
                  className="size-7 rounded-md bg-white object-contain p-0.5 shadow-xs"
                />
              </Link>

              <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-xs">
                <Link
                  href="/"
                  className="hidden items-center gap-1.5 font-semibold text-foreground hover:text-primary sm:inline-flex"
                >
                  <Image
                    src="/brand/caresense-mark.png"
                    alt=""
                    aria-hidden="true"
                    width={20}
                    height={20}
                    unoptimized
                    className="size-5 rounded bg-white object-contain p-0.5"
                  />
                  <span>{tCommon("brandName")}</span>
                </Link>
                <ChevronRight
                  className="hidden size-3.5 shrink-0 text-muted-foreground sm:inline"
                  aria-hidden="true"
                />
                <span className="truncate font-medium text-muted-foreground">
                  {tRoles(role)}
                  {userName ? (
                    <span className="hidden sm:inline">{` · ${userName}`}</span>
                  ) : null}
                </span>
                {activeItem && (
                  <>
                    <ChevronRight
                      className="size-3.5 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <span className="truncate font-semibold text-foreground">
                      {tNav(activeItem.key)}
                    </span>
                  </>
                )}
              </nav>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
              <span
                className="hidden text-xs text-muted-foreground tabular-nums lg:inline"
                suppressHydrationWarning
              >
                {formattedDate}
              </span>

              {role !== "patient" && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  aria-label="Quick search and navigation"
                  onClick={() => setCommandOpen(true)}
                  className="h-9 gap-2 px-2.5 text-xs text-muted-foreground"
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
                  "hidden h-9 rounded-md border bg-background px-2.5 text-xs font-medium outline-none focus-visible:outline-2 focus-visible:outline-ring md:block",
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
              <div className="hidden items-center gap-1 rounded-md border bg-background px-2 md:flex">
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
                className="h-9 gap-1.5 px-2.5"
                aria-label={`Notifications (${unreadCount} unread)`}
                onClick={() => setNotifOpen(true)}
              >
                <Bell className="size-4" aria-hidden="true" />
                <span className="tabular-nums">{unreadCount}</span>
              </Button>

              <label className="sr-only" htmlFor="palette-switcher">
                Design theme palette
              </label>
              <div className="hidden items-center gap-1 rounded-md border bg-background px-2 lg:flex">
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
                className="hidden size-9 sm:inline-flex"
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
            </div>
          </header>

          <main id="main-content" className="mx-auto w-full max-w-7xl min-w-0 flex-1 p-3 sm:p-6">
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
