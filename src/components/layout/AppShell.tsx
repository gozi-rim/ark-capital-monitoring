"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  FileSearch,
  LayoutDashboard,
  ListOrdered,
  LogOut,
  ShieldAlert,
} from "lucide-react";
import type { ReactNode } from "react";

interface NavItem {
  href: string;
  label: string;
  icon: typeof LayoutDashboard;
  phaseNote?: string;
}

const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard },
  { href: "/companies", label: "Companies", icon: Building2 },
  { href: "/transactions", label: "Transactions", icon: ListOrdered },
  { href: "/alerts", label: "Risk Alerts", icon: ShieldAlert },
  { href: "/ingestion", label: "Ingestion Audit", icon: FileSearch },
  { href: "/intelligence", label: "Intelligence", icon: Activity },
];

export function AppShell({
  userEmail,
  supabaseConfigured,
  children,
}: {
  userEmail: string | null;
  supabaseConfigured: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  async function handleSignOut() {
    await fetch("/api/auth/signout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex bg-surface-canvas text-ink-primary">
      <aside className="hidden md:flex md:w-64 md:flex-col border-r border-border-subtle bg-surface-card">
        <div className="px-6 py-5 border-b border-border-subtle">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary">
            Ark Capital
          </p>
          <p className="mt-1 text-sm font-medium text-ink-primary">
            Portfolio Monitoring
          </p>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive =
              item.href === "/"
                ? pathname === "/"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            const isImplemented = !item.phaseNote;

            if (!isImplemented) {
              return (
                <div
                  key={item.href}
                  className="flex items-center justify-between px-3 py-2 text-sm text-ink-muted rounded-md cursor-default"
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </span>
                  <span className="text-[11px] font-medium px-1.5 py-0.5 rounded bg-surface-subtle text-ink-muted">
                    {item.phaseNote}
                  </span>
                </div>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-2.5 px-3 py-2 text-sm font-medium rounded-md transition-colors ${
                  isActive
                    ? "bg-brand-primary text-white"
                    : "text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary"
                }`}
              >
                <Icon className="h-4 w-4" strokeWidth={1.75} />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="px-4 py-4 border-t border-border-subtle text-xs text-ink-muted space-y-2">
          <div className="flex items-center justify-between">
            <span>Currency</span>
            <span className="font-mono font-medium text-ink-secondary">NGN</span>
          </div>
          <div className="flex items-center justify-between">
            <span>Time zone</span>
            <span className="font-mono font-medium text-ink-secondary">WAT (UTC+1)</span>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="border-b border-border-subtle bg-surface-card">
          <div className="h-14 md:h-16 px-4 sm:px-6 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <span className="md:hidden text-xs font-semibold uppercase tracking-[0.12em] text-brand-primary shrink-0">
                Ark Capital
              </span>
              <div className="hidden md:flex items-center gap-2 text-xs text-ink-secondary">
                <span
                  className={`inline-block h-2 w-2 rounded-full ${
                    supabaseConfigured ? "bg-status-healthy" : "bg-status-warning"
                  }`}
                />
                <span>
                  {supabaseConfigured
                    ? "PostgreSQL connected"
                    : "Database configuration pending"}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {userEmail ? (
                <>
                  <span className="hidden sm:inline text-xs font-mono text-ink-secondary">
                    {userEmail}
                  </span>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <Link
                  href="/login"
                  className="inline-flex items-center px-3 py-1.5 text-xs font-medium rounded-md border border-border-subtle text-ink-secondary hover:bg-surface-subtle hover:text-ink-primary transition-colors whitespace-nowrap"
                >
                  Sign in
                </Link>
              )}
            </div>
          </div>

          <nav className="flex md:hidden flex-wrap items-center gap-1.5 px-4 pb-3 text-xs">
            {NAV_ITEMS.filter((item) => !item.phaseNote).map((item) => {
              const isActive =
                item.href === "/"
                  ? pathname === "/"
                  : pathname === item.href || pathname.startsWith(`${item.href}/`);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`px-2.5 py-1 rounded whitespace-nowrap ${
                    isActive
                      ? "bg-brand-primary text-white"
                      : "bg-surface-subtle text-ink-secondary hover:text-ink-primary"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
