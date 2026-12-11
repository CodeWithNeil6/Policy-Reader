"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  FileDiff,
  FileUp,
  Folder,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  Menu,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { useAuth } from "@/contexts/auth-context";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";

interface BreadcrumbItem {
  label: string;
  href?: string;
}

interface AppShellProps {
  title: string;
  subtitle?: string;
  breadcrumbs?: BreadcrumbItem[];
  headerActions?: React.ReactNode;
  showSearch?: boolean;
  searchQuery?: string;
  onSearchChange?: (q: string) => void;
  children: React.ReactNode;
}

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/documents", label: "My Documents", icon: Folder },
  { href: "/upload", label: "Upload Document", icon: FileUp },
  { href: "/compare", label: "Compare", icon: FileDiff },
  { href: "/profile", label: "Profile", icon: User },
  { href: "/settings", label: "Settings", icon: Settings },
];

export function AppShell({
  title,
  subtitle,
  breadcrumbs,
  headerActions,
  showSearch = false,
  searchQuery = "",
  onSearchChange,
  children,
}: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, isLoading, isDemoMode, logout, enterDemoSession } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const handleLogout = async () => {
    setAccountMenuOpen(false);
    await logout();
    router.push("/login");
  };

  if (isLoading) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-gutter-lg">
        <div className="rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-lg flex items-center gap-gutter-md">
          <span className="w-3 h-3 rounded-full bg-light-primary pulse-subtle" />
          <span className="font-body text-body-md text-light-on-surface-variant">
            Loading Policy Reader workspace...
          </span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="min-h-screen bg-light-surface flex items-center justify-center p-gutter-lg">
        <div className="max-w-md w-full rounded-lg bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xl flex flex-col gap-gutter-md text-center">
          <div className="w-10 h-10 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center mx-auto">
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          </div>
          <h1 className="font-headline text-headline-md text-light-on-surface">
            Sign in to access your workspace
          </h1>
          <p className="font-body text-body-md text-light-on-surface-variant">
            Your uploaded legal documents, analysis findings, and chat history stay strictly isolated to your authenticated session.
          </p>
          <div className="flex flex-col gap-gutter-sm pt-gutter-xs">
            <Link href="/login">
              <Button className="w-full">Sign in to Policy Reader</Button>
            </Link>
            {isDemoMode && (
              <Button variant="secondary" className="w-full" onClick={() => enterDemoSession()}>
                Explore Demo Workspace
              </Button>
            )}
            <Link href="/" className="font-label text-label-md text-light-on-surface-variant hover:text-light-on-surface pt-gutter-xs">
              Return to Landing Page
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex bg-light-surface text-light-on-surface dark:bg-dark-surface dark:text-dark-on-surface">
      {/* Persistent Desktop Sidebar Navigation */}
      <aside className="hidden lg:flex w-60 shrink-0 min-h-screen flex-col justify-between border-r border-light-outline-variant bg-light-surface-container-low p-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface-container-low">
        <div className="flex flex-col gap-gutter-lg">
          <Link
            href="/dashboard"
            className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs text-light-on-surface dark:text-dark-on-surface"
          >
            <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
              <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            </span>
            <span className="font-title text-title-md">Policy Reader</span>
          </Link>

          <nav aria-label="Workspace navigation" className="flex flex-col gap-gutter-xs">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive =
                pathname === item.href ||
                (item.href === "/documents" && pathname.startsWith("/documents/"));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full font-label text-label-lg transition-colors duration-state-change",
                    isActive
                      ? "bg-light-secondary-container text-light-on-secondary-container dark:bg-dark-secondary-container dark:text-dark-on-secondary-container"
                      : "text-light-on-surface-variant hover:bg-light-surface-container dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
                  )}
                >
                  <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </Link>
              );
            })}

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full font-label text-label-lg text-light-on-surface-variant hover:bg-light-surface-container transition-colors duration-state-change text-left dark:text-dark-on-surface-variant dark:hover:bg-dark-surface-container"
            >
              <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Help & Support</span>
            </button>
          </nav>

          {isDemoMode && (
            <div className="rounded-md bg-warning-container/70 border border-light-outline-variant p-gutter-sm flex flex-col gap-gutter-xs">
              <span className="font-mono text-mono-xs uppercase text-on-warning-container">
                Demo Mode Active
              </span>
              <p className="font-body text-body-sm text-on-warning-container">
                Sample data shown. Connect FastAPI backend for live AI & OCR verification.
              </p>
            </div>
          )}
        </div>

        {/* User Profile Footer */}
        <div className="pt-gutter-md border-t border-light-outline-variant flex items-center gap-gutter-sm px-gutter-xs dark:border-dark-outline-variant">
          <Link
            href="/profile"
            className="flex items-center gap-gutter-sm min-w-0 flex-1 hover:opacity-85 transition-opacity"
          >
            <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
              <span className="font-label text-label-md">{user.initials}</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-label text-label-lg text-light-on-surface truncate dark:text-dark-on-surface">
                {user.fullName}
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant truncate dark:text-dark-on-surface-variant">
                Isolated workspace
              </p>
            </div>
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            aria-label="Sign out"
            title="Sign out"
            className="inline-flex items-center justify-center w-8 h-8 rounded-full text-light-on-surface-variant hover:bg-light-surface-container hover:text-light-on-surface shrink-0"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Mobile / Tablet Slide-over Navigation */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-light-on-surface/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] bg-light-surface-container-low border-r border-light-outline-variant p-gutter-md flex flex-col justify-between min-h-screen dark:bg-dark-surface-container-low dark:border-dark-outline-variant">
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between">
                <Link
                  href="/dashboard"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-gutter-sm text-light-on-surface dark:text-dark-on-surface"
                >
                  <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center">
                    <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="font-title text-title-md">Policy Reader</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="w-8 h-8 rounded-full border border-light-outline-variant inline-flex items-center justify-center"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile navigation" className="flex flex-col gap-gutter-xs">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    pathname === item.href ||
                    (item.href === "/documents" && pathname.startsWith("/documents/"));
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(
                        "flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full font-label text-label-lg",
                        isActive
                          ? "bg-light-secondary-container text-light-on-secondary-container"
                          : "text-light-on-surface-variant hover:bg-light-surface-container"
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setHelpOpen(true);
                  }}
                  className="flex items-center gap-gutter-sm px-gutter-md py-gutter-sm rounded-full font-label text-label-lg text-light-on-surface-variant hover:bg-light-surface-container text-left"
                >
                  <HelpCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Help & Support</span>
                </button>
              </nav>
            </div>

            <div className="pt-gutter-md border-t border-light-outline-variant flex items-center justify-between gap-gutter-sm">
              <div className="flex items-center gap-gutter-sm min-w-0">
                <div className="w-8 h-8 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center shrink-0">
                  <span className="font-label text-label-md">{user.initials}</span>
                </div>
                <div className="min-w-0">
                  <p className="font-label text-label-md truncate">{user.fullName}</p>
                  <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                    {user.email}
                  </p>
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                Sign out
              </Button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Page Header */}
        <header className="border-b border-light-outline-variant bg-light-surface px-gutter-md md:px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md dark:border-dark-outline-variant dark:bg-dark-surface">
          <div className="flex items-start gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden mt-0.5 inline-flex items-center justify-center w-9 h-9 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-light-on-surface shrink-0"
            >
              <Menu className="w-4 h-4" aria-hidden="true" />
            </button>

            <div className="flex flex-col gap-gutter-xs min-w-0">
              {breadcrumbs && breadcrumbs.length > 0 && (
                <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs flex-wrap">
                  {breadcrumbs.map((bc, idx) => (
                    <React.Fragment key={bc.label}>
                      {idx > 0 && (
                        <span className="font-mono text-mono-xs text-light-on-surface-variant">/</span>
                      )}
                      {bc.href ? (
                        <Link
                          href={bc.href}
                          className="font-mono text-mono-sm text-light-on-surface-variant hover:text-light-on-surface"
                        >
                          {bc.label}
                        </Link>
                      ) : (
                        <span className="font-mono text-mono-sm text-light-primary">
                          {bc.label}
                        </span>
                      )}
                    </React.Fragment>
                  ))}
                </nav>
              )}
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <h1 className="font-headline text-headline-md text-light-on-surface truncate dark:text-dark-on-surface">
                  {title}
                </h1>
                {isDemoMode && (
                  <Badge variant="warning" className="lg:hidden">
                    Demo Mode
                  </Badge>
                )}
              </div>
              {subtitle && (
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          <div className="flex items-center gap-gutter-sm flex-wrap">
            {showSearch && onSearchChange && (
              <div className="relative hidden sm:block">
                <Search
                  className="w-4 h-4 text-light-on-surface-variant absolute left-3 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => onSearchChange(e.target.value)}
                  placeholder="Search documents..."
                  aria-label="Search documents"
                  className="pl-9 pr-4 py-1.5 rounded-full border border-light-outline-variant bg-light-surface-container-lowest text-body-sm text-light-on-surface placeholder:text-light-on-surface-variant focus:outline-none focus:border-light-primary dark:bg-dark-surface-container-low dark:border-dark-outline-variant dark:text-dark-on-surface"
                />
              </div>
            )}

            {headerActions}

            {/* Account Dropdown */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((o) => !o)}
                aria-expanded={accountMenuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                className="inline-flex items-center gap-gutter-xs pl-1 pr-2 py-1 rounded-full border border-light-outline-variant bg-light-surface-container-lowest hover:bg-light-surface-container transition-colors dark:bg-dark-surface-container-low dark:border-dark-outline-variant"
              >
                <span className="w-7 h-7 rounded-full bg-light-primary text-light-on-primary inline-flex items-center justify-center font-label text-label-md">
                  {user.initials}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-light-on-surface-variant" aria-hidden="true" />
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-md bg-light-surface-container-lowest border border-light-outline-variant p-gutter-xs z-40 dark:bg-dark-surface-container-low dark:border-dark-outline-variant"
                >
                  <div className="px-gutter-sm py-gutter-xs border-b border-light-outline-variant mb-1 dark:border-dark-outline-variant">
                    <p className="font-title text-title-md truncate">{user.fullName}</p>
                    <p className="font-body text-body-sm text-light-on-surface-variant truncate">
                      {user.email}
                    </p>
                  </div>
                  <Link
                    href="/profile"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md hover:bg-light-surface-container"
                  >
                    <User className="w-4 h-4" aria-hidden="true" />
                    Profile
                  </Link>
                  <Link
                    href="/settings"
                    role="menuitem"
                    onClick={() => setAccountMenuOpen(false)}
                    className="flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md hover:bg-light-surface-container"
                  >
                    <Settings className="w-4 h-4" aria-hidden="true" />
                    Settings
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-gutter-sm px-gutter-sm py-gutter-xs rounded-sm font-label text-label-md text-light-error hover:bg-light-error-container text-left"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <div className="flex-1 flex flex-col min-w-0">{children}</div>
      </div>

      {/* Help & Support Dialog */}
      <Dialog
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
        title="Policy Reader Help & Legal Notice"
        description="Understanding how Policy Reader analyses documents and verifies findings."
      >
        <div className="flex flex-col gap-gutter-md">
          <div className="rounded-md bg-light-surface-container-low border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md">Document Isolation & Verification</h3>
            <p className="font-body text-body-sm text-light-on-surface-variant">
              Every uploaded file receives an isolated case ID. Pages that fail OCR or text extraction are explicitly flagged and never silently marked complete.
            </p>
          </div>
          <div className="rounded-md bg-warning-container/60 border border-light-outline-variant p-gutter-md flex flex-col gap-gutter-xs">
            <h3 className="font-title text-title-md text-on-warning-container">Informational Disclaimer</h3>
            <p className="font-body text-body-sm text-on-warning-container">
              Policy Reader helps you understand document contents before you accept them. It does not replace qualified legal advice, title verification, or official records.
            </p>
          </div>
          <div className="flex justify-end">
            <Button onClick={() => setHelpOpen(false)}>Close</Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}
