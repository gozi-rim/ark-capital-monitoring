"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  BookOpenText,
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import { ArkLogo, ArkLogoMark } from "@/components/brand/ArkLogo";
import type { ShellNavData } from "@/lib/finance/queries";
import { formatWatDateTime } from "@/lib/format/display";

const SIDEBAR_STORAGE_KEY = "ark_sidebar_collapsed";
const NOTIFICATIONS_SEEN_KEY = "ark_notifications_seen_key";

function getInitials(name: string | null | undefined, email: string | null): string {
  const source = name?.trim() || email?.split("@")[0] || "AC";
  const parts = source.split(/[\s._-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutGrid },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/transactions", label: "Transactions", icon: ArrowLeftRight },
  { href: "/alerts", label: "Risk Alerts", icon: ShieldAlert },
  { href: "/ingestion", label: "Ingestion", icon: Upload },
  { href: "/intelligence", label: "Intelligence", icon: BookOpenText },
];

export function AppShell({
  userEmail,
  userFullName,
  supabaseConfigured,
  navData,
  children,
}: {
  userEmail: string | null;
  userFullName?: string | null;
  supabaseConfigured: boolean;
  navData?: ShellNavData;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [seenNotifKey, setSeenNotifKey] = useState<string | null>(null);
  const notificationsRef = useRef<HTMLDivElement>(null);
  const [companiesExpanded, setCompaniesExpanded] = useState(
    () => pathname === "/companies" || pathname.startsWith("/companies/")
  );

  useEffect(() => {
    try {
      if (window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === "true") {
        setSidebarCollapsed(true);
      }
      const savedSeen = window.localStorage.getItem(NOTIFICATIONS_SEEN_KEY);
      if (savedSeen) {
        setSeenNotifKey(savedSeen);
      }
    } catch {
      // Ignore storage read errors in restricted contexts.
    }
  }, []);

  function toggleDesktopSidebar() {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage write errors.
      }
      return next;
    });
  }

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!notificationsOpen) {
      return;
    }
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setNotificationsOpen(false);
      }
    }
    function handlePointerDown(event: PointerEvent) {
      if (
        notificationsRef.current &&
        !notificationsRef.current.contains(event.target as Node)
      ) {
        setNotificationsOpen(false);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [notificationsOpen]);

  const companies = navData?.companies ?? [];
  const openAlertsCount = navData?.openAlertsCount ?? 0;
  const highAlertsCount = navData?.highAlertsCount ?? 0;
  const notifications = navData?.notifications ?? [];
  const latestNotifKey = `${openAlertsCount}:${notifications[0]?.id ?? "none"}`;
  const hasUnread = notifications.length > 0 && seenNotifKey !== latestNotifKey;
  const displayName = userFullName?.trim() || "Monitoring Officer";
  const initials = getInitials(userFullName, userEmail);

  function handleMarkAllRead() {
    setSeenNotifKey(latestNotifKey);
    try {
      window.localStorage.setItem(NOTIFICATIONS_SEEN_KEY, latestNotifKey);
    } catch {
      // Ignore storage write errors.
    }
  }

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  function renderNavLinks(options?: {
    onNavigate?: () => void;
    collapsed?: boolean;
  }) {
    const onNavigate = options?.onNavigate;
    const collapsed = Boolean(options?.collapsed);

    return NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const isActive =
        item.href === "/dashboard"
          ? pathname === "/dashboard"
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
      const isCompanies = item.href === "/companies";
      const isAlerts = item.href === "/alerts";
      const isCompanyDetail = pathname.startsWith("/companies/");

      if (collapsed) {
        const tooltipLabel = isCompanies && companies.length > 0
          ? `${item.label} (${companies.length})`
          : isAlerts && openAlertsCount > 0
            ? `${item.label} (${openAlertsCount} open)`
            : item.label;

        return (
          <div key={item.href}>
            <Link
              href={item.href}
              onClick={onNavigate}
              title={tooltipLabel}
              aria-label={tooltipLabel}
              className={`relative w-10 h-10 mx-auto rounded-lg flex items-center justify-center transition-colors ${
                isActive
                  ? "bg-brand-primary-soft text-brand-primary"
                  : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.65} />
              {isAlerts && openAlertsCount > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute top-2 right-2 h-1.5 w-1.5 rounded-full ${
                    highAlertsCount > 0 ? "bg-status-critical" : "bg-ink-muted"
                  }`}
                />
              )}
            </Link>
          </div>
        );
      }

      if (isCompanies && companies.length > 0) {
        const highlightParent = isActive && !isCompanyDetail;
        return (
          <div key={item.href}>
            <div
              className={`flex items-center justify-between rounded-lg transition-colors ${
                highlightParent
                  ? "bg-brand-primary-soft text-brand-primary font-semibold"
                  : isActive
                    ? "text-ink-primary font-semibold hover:bg-surface-subtle"
                    : "text-ink-secondary font-medium hover:bg-surface-subtle hover:text-ink-primary"
              }`}
            >
              <Link
                href={item.href}
                onClick={onNavigate}
                className="flex-1 flex items-center gap-2.5 pl-3 pr-1 py-2 text-[13px] min-w-0"
              >
                <Icon className="h-4 w-4 shrink-0" strokeWidth={1.65} />
                <span className="truncate">{item.label}</span>
              </Link>
              <button
                type="button"
                onClick={() => setCompaniesExpanded((prev) => !prev)}
                aria-expanded={companiesExpanded}
                aria-label={companiesExpanded ? "Collapse companies" : "Expand companies"}
                className="inline-flex items-center gap-1.5 pl-1.5 pr-2.5 py-2 text-ink-muted hover:text-ink-primary transition-colors cursor-pointer shrink-0"
              >
                <span
                  className={`text-[11.5px] font-medium tabular-nums ${
                    highlightParent ? "text-brand-primary" : "text-ink-muted"
                  }`}
                >
                  {companies.length}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-200 ease-out ${
                    companiesExpanded ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.65}
                />
              </button>
            </div>

            {companiesExpanded && (
              <div className="mt-0.5 space-y-0.5 pl-9 pr-2 pb-1 motion-dropdown">
                {companies.map((company) => {
                  const companyHref = `/companies/${company.slug}`;
                  const activeCompany = pathname === companyHref;
                  return (
                    <Link
                      key={company.slug}
                      href={companyHref}
                      onClick={onNavigate}
                      className={`block py-1.5 text-[12.5px] truncate transition-colors ${
                        activeCompany
                          ? "font-semibold text-brand-primary"
                          : "text-ink-muted hover:text-ink-primary"
                      }`}
                    >
                      {company.name}
                    </Link>
                  );
                })}
              </div>
            )}
          </div>
        );
      }

      return (
        <div key={item.href}>
          <Link
            href={item.href}
            onClick={onNavigate}
            className={`flex items-center justify-between gap-2 px-3 py-2 text-[13px] rounded-lg transition-colors ${
              isActive
                ? "bg-brand-primary-soft text-brand-primary font-semibold"
                : "text-ink-secondary font-medium hover:bg-surface-subtle hover:text-ink-primary"
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className="h-4 w-4 shrink-0" strokeWidth={1.65} />
              <span className="truncate">{item.label}</span>
            </span>

            {isAlerts && openAlertsCount > 0 && (
              <span
                className={`text-[11.5px] tabular-nums ${
                  isActive ? "font-semibold text-brand-primary" : "font-medium text-ink-muted"
                }`}
              >
                {openAlertsCount}
              </span>
            )}
          </Link>
        </div>
      );
    });
  }

  return (
    <div className="min-h-screen flex bg-surface-canvas text-ink-primary overflow-x-clip">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden md:flex shrink-0 flex-col bg-surface-sidebar border-r border-border-subtle sticky top-0 h-screen z-40 overflow-visible transition-[width] duration-200 ease-out motion-reduce:transition-none ${
          sidebarCollapsed ? "md:w-[68px]" : "md:w-[236px]"
        }`}
      >
        <button
          type="button"
          onClick={toggleDesktopSidebar}
          aria-label={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!sidebarCollapsed}
          title={sidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="hidden md:inline-flex absolute top-5 -right-3 z-40 h-6 w-6 items-center justify-center rounded-full bg-white border border-border-strong/80 text-ink-secondary hover:text-ink-primary hover:border-brand-primary/40 shadow-[0_1px_3px_rgba(11,21,39,0.08)] transition-colors cursor-pointer"
        >
          {sidebarCollapsed ? (
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={1.75} />
          ) : (
            <ChevronLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
          )}
        </button>

        <div
          className={`h-16 flex items-center shrink-0 overflow-hidden ${
            sidebarCollapsed ? "justify-center px-0" : "px-5 gap-2.5"
          }`}
        >
          {sidebarCollapsed ? (
            <Link
              href="/dashboard"
              aria-label="Ark Capital Overview"
              title="Ark Capital"
              className="inline-flex items-center justify-center"
            >
              <ArkLogoMark size="sm" />
            </Link>
          ) : (
            <Link href="/dashboard" className="flex items-center">
              <ArkLogo size="sm" />
            </Link>
          )}
        </div>

        <nav
          className={`flex-1 py-2 space-y-0.5 overflow-y-auto overflow-x-hidden ${
            sidebarCollapsed ? "px-2" : "px-3"
          }`}
        >
          {renderNavLinks({ collapsed: sidebarCollapsed })}
        </nav>

        <div
          className={`py-3 border-t border-border-subtle shrink-0 overflow-hidden ${
            sidebarCollapsed ? "px-2" : "px-3"
          }`}
        >
          {userEmail &&
            (sidebarCollapsed ? (
              <button
                type="button"
                onClick={handleSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="btn-press w-10 h-10 mx-auto flex items-center justify-center text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.65} />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignOut}
                className="btn-press w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg cursor-pointer"
              >
                <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.65} />
                <span>Sign out</span>
              </button>
            ))}
          {sidebarCollapsed ? (
            <p
              title="NGN · WAT (UTC+1)"
              className="pt-1.5 text-center text-[10px] font-medium text-ink-muted"
            >
              NGN
            </p>
          ) : (
            <p className="px-3 pt-1.5 text-[11px] text-ink-muted">NGN · WAT (UTC+1)</p>
          )}
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-[#0b1527]/30 backdrop-blur-[1px] flex motion-backdrop"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[264px] max-w-[85vw] bg-surface-sidebar h-full flex flex-col border-r border-border-subtle shadow-[0_24px_60px_-24px_rgba(11,21,39,0.28)] motion-drawer-left"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-border-subtle shrink-0">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center"
              >
                <ArkLogo size="sm" />
              </Link>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="btn-press h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.65} />
              </button>
            </div>

            <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
              {renderNavLinks({
                onNavigate: () => setMobileMenuOpen(false),
                collapsed: false,
              })}
            </nav>

            <div className="px-3 py-3 border-t border-border-subtle shrink-0">
              {userEmail && (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="btn-press w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg cursor-pointer"
                >
                  <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.65} />
                  <span>Sign out</span>
                </button>
              )}
              <p className="px-3 pt-1.5 text-[11px] text-ink-muted">NGN · WAT (UTC+1)</p>
            </div>
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface-canvas border-b border-border-subtle/80 px-4 sm:px-8 flex items-center justify-between gap-4 shrink-0 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="btn-press md:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <Menu className="h-4 w-4" strokeWidth={1.65} />
            </button>
            <Link href="/dashboard" className="md:hidden flex items-center shrink-0">
              <ArkLogo size="sm" />
            </Link>
            {!supabaseConfigured && (
              <span className="inline-flex items-center text-xs font-medium text-status-warning bg-status-warning-bg px-2.5 py-1 rounded-[5px]">
                Database setup pending
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <div ref={notificationsRef} className="relative">
              <button
                type="button"
                onClick={() => setNotificationsOpen((prev) => !prev)}
                aria-label="Notifications"
                aria-expanded={notificationsOpen}
                aria-haspopup="dialog"
                className="relative h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition-colors cursor-pointer"
              >
                <Bell className="h-4 w-4" strokeWidth={1.65} />
                {hasUnread && (
                  <span
                    aria-hidden="true"
                    className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-status-critical"
                  />
                )}
              </button>

              {notificationsOpen && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setNotificationsOpen(false)}
                    className="sm:hidden fixed inset-0 top-16 z-40 bg-[#0b1527]/15"
                  />
                  <div
                    role="dialog"
                    aria-label="Notifications"
                    className="fixed left-4 right-4 top-[4.5rem] w-auto max-h-[calc(100dvh-5.5rem)] flex flex-col sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[360px] sm:max-w-[calc(100vw-2rem)] sm:max-h-[440px] bg-white border border-border-subtle rounded-xl shadow-[0_16px_40px_-16px_rgba(11,21,39,0.22)] z-50 overflow-hidden motion-dropdown"
                  >
                    <div className="px-4 py-3 border-b border-border-subtle flex items-center justify-between gap-2 shrink-0">
                      <span className="text-[13px] font-semibold text-ink-primary">
                        Notifications
                      </span>
                      <div className="flex items-center gap-3">
                        {hasUnread && (
                          <button
                            type="button"
                            onClick={handleMarkAllRead}
                            className="text-xs font-medium text-brand-accent hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setNotificationsOpen(false)}
                          aria-label="Close notifications"
                          className="sm:hidden h-7 w-7 inline-flex items-center justify-center rounded-md text-ink-muted hover:text-ink-primary hover:bg-surface-subtle cursor-pointer"
                        >
                          <X className="h-4 w-4" strokeWidth={1.65} />
                        </button>
                      </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-border-subtle">
                      {notifications.length === 0 ? (
                        <p className="px-4 py-8 text-center text-xs text-ink-muted">
                          No notifications right now.
                        </p>
                      ) : (
                        notifications.map((item) => {
                          const severityColor =
                            item.severity === "high"
                              ? "text-status-critical"
                              : item.severity === "medium"
                                ? "text-status-warning"
                                : "text-ink-muted";
                          const severityLabel =
                            item.severity === "high"
                              ? "High"
                              : item.severity === "medium"
                                ? "Medium"
                                : "Low";
                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => setNotificationsOpen(false)}
                              className="block px-4 py-3 hover:bg-surface-hover transition-colors"
                            >
                              <p className="text-[13px] font-medium text-ink-primary leading-snug">
                                {item.title}
                              </p>
                              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] tabular-nums">
                                <span className="text-ink-muted truncate">
                                  {item.companyName} · {formatWatDateTime(item.triggeredAt)}
                                </span>
                                <span className={`shrink-0 font-medium ${severityColor}`}>
                                  {severityLabel}
                                </span>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>

                    {openAlertsCount > 0 && (
                      <div className="px-4 py-2.5 border-t border-border-subtle bg-surface-sidebar/60 text-center shrink-0">
                        <Link
                          href="/alerts"
                          onClick={() => setNotificationsOpen(false)}
                          className="text-xs font-medium text-brand-accent hover:underline"
                        >
                          View all alerts ({openAlertsCount})
                        </Link>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {userEmail ? (
              <div className="flex items-center gap-2.5 pl-1">
                <span className="h-8 w-8 rounded-full bg-brand-primary text-white text-[11px] font-semibold inline-flex items-center justify-center shrink-0">
                  {initials}
                </span>
                <div className="hidden sm:block leading-tight">
                  <p className="text-[13px] font-medium text-ink-primary">{displayName}</p>
                  <p className="text-[11px] text-ink-muted truncate max-w-[190px]">
                    {userEmail}
                  </p>
                </div>
              </div>
            ) : (
              <Link
                href="/login"
                className="btn-press inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 text-ink-primary hover:bg-surface-subtle whitespace-nowrap"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 bg-surface-canvas px-4 sm:px-8 lg:px-10 py-5 sm:py-7 max-w-[1280px] w-full mx-auto min-w-0">
          <div key={pathname} className="motion-page">
            {children}
          </div>
        </main>
      </div>
    </div>
  );
}
