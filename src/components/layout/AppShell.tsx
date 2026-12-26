"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Bell,
  BookOpenText,
  Building2,
  ChevronDown,
  LayoutGrid,
  LogOut,
  Menu,
  ShieldAlert,
  Upload,
  X,
} from "lucide-react";
import type { ShellNavData } from "@/lib/finance/queries";

function ArkMark() {
  return (
    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-brand-primary shrink-0">
      <svg
        width="14"
        height="14"
        viewBox="0 0 14 14"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <path
          d="M2.5 11L6.25 3H7.75L11.5 11"
          stroke="white"
          strokeWidth="1.6"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M4.2 8.2H9.8"
          stroke="white"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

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
  const [companiesExpanded, setCompaniesExpanded] = useState(
    () => pathname === "/companies" || pathname.startsWith("/companies/")
  );

  const companies = navData?.companies ?? [];
  const openAlertsCount = navData?.openAlertsCount ?? 0;
  const highAlertsCount = navData?.highAlertsCount ?? 0;
  const displayName = userFullName?.trim() || "Monitoring Officer";
  const initials = getInitials(userFullName, userEmail);

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/");
    router.refresh();
  }

  function renderNavLinks(onNavigate?: () => void) {
    return NAV_ITEMS.map((item) => {
      const Icon = item.icon;
      const isActive =
        item.href === "/dashboard"
          ? pathname === "/dashboard"
          : pathname === item.href || pathname.startsWith(`${item.href}/`);
      const isCompanies = item.href === "/companies";
      const isAlerts = item.href === "/alerts";
      const isCompanyDetail = pathname.startsWith("/companies/");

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
                <span className="text-[11px] font-medium tabular-nums px-1.5 py-0.5 rounded-md bg-surface-subtle text-ink-muted">
                  {companies.length}
                </span>
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform duration-150 ${
                    companiesExpanded ? "rotate-180" : ""
                  }`}
                  strokeWidth={1.65}
                />
              </button>
            </div>

            {companiesExpanded && (
              <div className="mt-0.5 space-y-0.5 pl-9 pr-2 pb-1">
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
                className={`text-[11px] font-semibold tabular-nums px-1.5 py-0.5 rounded-md ${
                  highAlertsCount > 0
                    ? "bg-status-critical-bg text-status-critical"
                    : "bg-surface-subtle text-ink-secondary"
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
    <div className="min-h-screen flex bg-surface-canvas text-ink-primary">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-[236px] shrink-0 flex-col bg-surface-sidebar border-r border-border-subtle sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center gap-2.5 shrink-0">
          <Link href="/dashboard" className="flex items-center gap-2.5">
            <ArkMark />
            <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
              Ark Capital
            </span>
          </Link>
        </div>

        <nav className="flex-1 px-3 py-2 space-y-0.5 overflow-y-auto">
          {renderNavLinks()}
        </nav>

        <div className="px-3 py-3 border-t border-border-subtle shrink-0">
          {userEmail ? (
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer"
            >
              <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.65} />
              <span>Sign out</span>
            </button>
          ) : (
            <Link
              href="/login"
              className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg transition-colors"
            >
              <span>Sign in</span>
            </Link>
          )}
          <p className="px-3 pt-1.5 text-[11px] text-ink-muted">NGN · WAT (UTC+1)</p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 md:hidden bg-[#0b1527]/30 backdrop-blur-[1px] flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <aside
            className="w-[264px] max-w-[85vw] bg-surface-sidebar h-full flex flex-col border-r border-border-subtle shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="h-16 px-5 flex items-center justify-between border-b border-border-subtle shrink-0">
              <Link
                href="/dashboard"
                onClick={() => setMobileMenuOpen(false)}
                className="flex items-center gap-2.5"
              >
                <ArkMark />
                <span className="text-[15px] font-semibold tracking-[-0.02em] text-ink-primary">
                  Ark Capital
                </span>
              </Link>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileMenuOpen(false)}
                className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle cursor-pointer"
              >
                <X className="h-4 w-4" strokeWidth={1.65} />
              </button>
            </div>

            <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
              {renderNavLinks(() => setMobileMenuOpen(false))}
            </nav>

            <div className="px-3 py-3 border-t border-border-subtle shrink-0">
              {userEmail ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg transition-colors cursor-pointer"
                >
                  <LogOut className="h-4 w-4 shrink-0" strokeWidth={1.65} />
                  <span>Sign out</span>
                </button>
              ) : (
                <Link
                  href="/login"
                  onClick={() => setMobileMenuOpen(false)}
                  className="w-full flex items-center gap-2.5 px-3 py-2 text-[13px] font-medium text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle rounded-lg transition-colors"
                >
                  <span>Sign in</span>
                </Link>
              )}
              <p className="px-3 pt-1.5 text-[11px] text-ink-muted">NGN · WAT (UTC+1)</p>
            </div>
          </aside>
        </div>
      )}

      {/* Workspace Column */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="h-16 bg-surface-canvas border-b border-border-subtle/80 px-5 sm:px-8 flex items-center justify-between gap-4 shrink-0 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileMenuOpen(true)}
              className="md:hidden h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:bg-surface-subtle cursor-pointer"
            >
              <Menu className="h-4 w-4" strokeWidth={1.65} />
            </button>
            <Link href="/dashboard" className="md:hidden flex items-center gap-2 shrink-0">
              <ArkMark />
              <span className="text-[14px] font-semibold tracking-[-0.02em] text-ink-primary">
                Ark Capital
              </span>
            </Link>
            {!supabaseConfigured && (
              <span className="inline-flex items-center gap-1.5 text-xs font-medium text-status-warning bg-status-warning-bg px-2.5 py-1 rounded-md">
                <span className="h-1.5 w-1.5 rounded-full bg-status-warning" />
                Database setup pending
              </span>
            )}
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/alerts"
              aria-label="Risk alerts"
              className="relative h-8 w-8 inline-flex items-center justify-center rounded-lg text-ink-secondary hover:text-ink-primary hover:bg-surface-subtle transition-colors"
            >
              <Bell className="h-4 w-4" strokeWidth={1.65} />
              {highAlertsCount > 0 && (
                <span className="absolute top-1.5 right-1.5 h-1.5 w-1.5 rounded-full bg-status-critical" />
              )}
            </Link>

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
                className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-lg border border-border-strong/80 text-ink-primary hover:bg-surface-subtle transition-colors whitespace-nowrap"
              >
                Sign in
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 bg-surface-canvas px-5 sm:px-8 lg:px-10 py-7 max-w-[1280px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
