"use client";

import { Moon, Search, Sparkles, Sun, X } from "@/components/icons";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "sidebar:collapsed";
const THEME_STORAGE_KEY = "theme";

function subscribeSidebarCollapsed(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }
  window.addEventListener("sidebar-collapsed-change", callback);
  return () => window.removeEventListener("sidebar-collapsed-change", callback);
}

function readSidebarCollapsed() {
  return typeof document !== "undefined" && document.documentElement.hasAttribute("data-sidebar-collapsed");
}

export function CollapsibleShell({
  children,
  command,
  nav,
}: {
  children: React.ReactNode;
  command: React.ReactNode;
  nav: React.ReactNode;
}) {
  const pathname = usePathname();
  const collapsed = useSyncExternalStore(subscribeSidebarCollapsed, readSidebarCollapsed, () => false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  function setSidebarCollapsed(nextCollapsed: boolean) {
    try {
      if (nextCollapsed) {
        window.localStorage.setItem(STORAGE_KEY, "1");
        document.documentElement.setAttribute("data-sidebar-collapsed", "");
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        document.documentElement.removeAttribute("data-sidebar-collapsed");
      }
      window.dispatchEvent(new Event("sidebar-collapsed-change"));
    } catch {
      // Local storage can be unavailable in hardened browser contexts.
    }
  }

  function toggleTheme() {
    try {
      const currentTheme =
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      const nextTheme = currentTheme === "dark" ? "light" : "dark";
      window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      document.documentElement.setAttribute("data-theme", nextTheme);
    } catch {
      // Theme switching is cosmetic; ignore storage errors in restricted contexts.
    }
  }

  return (
    <div className="h-dvh overflow-hidden bg-[color:var(--bg)] text-[color:var(--fg)]">
      <div className="flex h-full overflow-hidden">
        <aside
          data-shell-sidebar="true"
          aria-hidden={collapsed}
          className={`hidden h-full w-[248px] shrink-0 flex-col overflow-y-auto border-r-[0.5px] border-[color:var(--border)] bg-[color:var(--sidebar)] px-2 pb-3 transition-[margin,opacity] duration-200 lg:flex ${
            collapsed ? "-ml-[248px] opacity-0" : "ml-0 opacity-100"
          }`}
        >
          <div className="flex min-h-full flex-col">
            <div className="mb-1 flex h-[40px] items-center gap-1">
              <Link
                href="/"
                className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-[14px] font-semibold text-[color:var(--fg)] transition-colors hover:bg-[color:var(--bg-hover)]"
              >
                <span className="grid h-[18px] w-[18px] shrink-0 place-items-center text-[color:var(--accent)]">
                  <Sparkles className="h-4 w-4" />
                </span>
                <span className="truncate">Econ Papers</span>
              </Link>
              <button
                type="button"
                onClick={() => setSidebarCollapsed(true)}
                className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[color:var(--fg-faint)] transition-colors hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                aria-label="Toggle sidebar"
                title="Toggle sidebar"
              >
                <RailToggleIcon className="h-4 w-4" flipped />
              </button>
            </div>

            <div className="min-h-0 flex-1">{nav}</div>
          </div>
        </aside>

        <button
          type="button"
          data-shell-open-sidebar="true"
          onClick={() => setSidebarCollapsed(false)}
          className={`fixed left-2 top-2 z-50 hidden h-7 w-7 place-items-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg-translucent)] text-[color:var(--fg-faint)] shadow-[var(--shadow-sm)] backdrop-blur transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] lg:grid ${
            collapsed ? "opacity-100" : "pointer-events-none opacity-0"
          }`}
          aria-label="Open sidebar"
          title="Open sidebar"
        >
          <RailToggleIcon className="h-4 w-4" />
        </button>

        <main className="h-full min-w-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-30 hidden h-10 items-center justify-between border-b border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 backdrop-blur lg:flex">
            <div className="mx-auto flex h-full w-full max-w-[912px] items-center justify-between">
              <span className="min-w-0 truncate text-[13px] font-medium text-[color:var(--fg)]">
                {pageTitle(pathname)}
              </span>

              <div className="flex items-center gap-2">
                <div className="hidden w-60 md:block">{command}</div>
                <ThemeToggleButton onClick={toggleTheme} />
              </div>
            </div>
          </div>

          <div className="sticky top-0 z-20 border-b border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 py-2 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between">
              <div className="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                  aria-label="Open navigation"
                  title="Open navigation"
                >
                  <RailToggleIcon className="h-4 w-4" />
                </button>
                <Link
                  href="/"
                  className="flex min-w-0 items-center gap-2 text-[14px] font-semibold"
                >
                  <span className="grid h-[18px] w-[18px] shrink-0 place-items-center text-[color:var(--accent)]">
                    <Sparkles className="h-4 w-4" />
                  </span>
                  <span className="truncate">Econ Papers</span>
                </Link>
              </div>
              <div className="flex items-center gap-1.5">
                <ThemeToggleButton onClick={toggleTheme} />
                <Link
                  href="/papers"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--border)] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                  aria-label="Search papers"
                >
                  <Search className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>

          {mobileNavOpen ? (
            <div className="fixed inset-0 z-50 lg:hidden">
              <button
                type="button"
                className="absolute inset-0 cursor-default bg-black/20 backdrop-blur-[1px]"
                aria-label="Close navigation"
                onClick={() => setMobileNavOpen(false)}
              />
              <aside
                className="relative flex h-dvh w-[280px] max-w-[calc(100vw-48px)] flex-col overflow-y-auto border-r border-[color:var(--border)] bg-[color:var(--sidebar)] px-2 pb-3 shadow-[var(--shadow-lg)]"
                onClickCapture={(event) => {
                  if (event.target instanceof Element && event.target.closest("a")) {
                    setMobileNavOpen(false);
                  }
                }}
              >
                <div className="mb-1 flex h-[44px] items-center gap-1">
                  <Link
                    href="/"
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-2 py-1.5 text-[14px] font-semibold text-[color:var(--fg)] transition-colors hover:bg-[color:var(--bg-hover)]"
                  >
                    <span className="grid h-[18px] w-[18px] shrink-0 place-items-center text-[color:var(--accent)]">
                      <Sparkles className="h-4 w-4" />
                    </span>
                    <span className="truncate">Econ Papers</span>
                  </Link>
                  <button
                    type="button"
                    onClick={() => setMobileNavOpen(false)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-[color:var(--fg-faint)] transition-colors hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                    aria-label="Close navigation"
                    title="Close navigation"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="min-h-0 flex-1">{nav}</div>
              </aside>
            </div>
          ) : null}

          <div className="mx-auto w-full max-w-[912px]">{children}</div>
        </main>
      </div>
    </div>
  );
}

function pageTitle(pathname: string) {
  if (pathname === "/") {
    return "Feed";
  }
  if (pathname === "/papers") {
    return "Papers";
  }
  if (pathname.startsWith("/papers/")) {
    return "Paper";
  }
  if (pathname === "/sources") {
    return "Sources";
  }
  if (pathname === "/saved") {
    return "Saved";
  }
  if (pathname === "/game") {
    return "Paper Swipe";
  }
  if (pathname === "/project") {
    return "Project";
  }
  if (pathname === "/changelog") {
    return "Changelog";
  }
  return "Econ Papers";
}

function ThemeToggleButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] text-[color:var(--fg-muted)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
      aria-label="Toggle light and dark theme"
      title="Toggle theme"
    >
      <Moon className="h-4 w-4" data-theme-icon="moon" />
      <Sun className="h-4 w-4" data-theme-icon="sun" />
    </button>
  );
}

function RailToggleIcon({
  className,
  flipped = false,
}: {
  className?: string;
  flipped?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 20 20"
      fill="currentColor"
      aria-hidden="true"
      className={className}
      style={{ transform: flipped ? "scaleX(-1)" : undefined }}
    >
      <path d="m5.492 4.158 5.4 5.4a.625.625 0 0 1 0 .884l-5.4 5.4a.625.625 0 1 1-.884-.884L9.566 10 4.608 5.042a.625.625 0 1 1 .884-.884Z" />
      <path d="M14.375 4.25a.625.625 0 0 1 .625.625v10.25a.625.625 0 1 1-1.25 0V4.875a.625.625 0 0 1 .625-.625Z" />
    </svg>
  );
}
