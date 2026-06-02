"use client";

import { Menu, PanelLeftClose, Search } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

const STORAGE_KEY = "sidebar:collapsed";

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
  const [collapsed, setCollapsed] = useState(false);

  function setSidebarCollapsed(nextCollapsed: boolean) {
    setCollapsed(nextCollapsed);
    try {
      if (nextCollapsed) {
        window.localStorage.setItem(STORAGE_KEY, "1");
        document.documentElement.setAttribute("data-sidebar-collapsed", "");
      } else {
        window.localStorage.removeItem(STORAGE_KEY);
        document.documentElement.removeAttribute("data-sidebar-collapsed");
      }
    } catch {
      // Local storage can be unavailable in hardened browser contexts.
    }
  }

  return (
    <div className="h-dvh overflow-hidden bg-[color:var(--bg)] text-[color:var(--fg)]">
      <div className="flex h-full overflow-hidden">
        <aside
          data-shell-sidebar="true"
          aria-hidden={collapsed}
          className={`hidden h-full w-[248px] shrink-0 flex-col overflow-y-auto border-r border-[color:var(--border)] bg-[color:var(--sidebar)] transition-[margin,opacity] duration-200 lg:flex ${
            collapsed ? "-ml-[248px] opacity-0" : "ml-0 opacity-100"
          }`}
        >
          <div className="flex min-h-full flex-col">
            <div className="border-b border-[color:var(--border)] px-3 py-3">
              <div className="flex items-center gap-1">
                <Link href="/" className="flex min-w-0 flex-1 items-center gap-2 rounded-md">
                  <span className="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-md bg-[color:var(--fg)] font-mono text-[12px] font-bold text-[color:var(--fg-on-fill)]">
                    E
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate text-[14px] font-semibold leading-none tracking-tight">
                      Econ Papers
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-[color:var(--fg-faint)]">
                      Research terminal
                    </span>
                  </span>
                </Link>
                <button
                  type="button"
                  onClick={() => setSidebarCollapsed(true)}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
                  aria-label="Collapse sidebar"
                  title="Collapse sidebar"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="border-b border-[color:var(--border)] px-2 py-2">{command}</div>
            <div className="min-h-0 flex-1">{nav}</div>
          </div>
        </aside>

        <main className="h-full min-w-0 flex-1 overflow-y-auto">
          <div className="sticky top-0 z-30 hidden h-10 items-center justify-between border-b border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 backdrop-blur lg:flex">
            <div className="flex min-w-0 items-center gap-2">
              <button
                type="button"
                data-shell-open-sidebar="true"
                onClick={() => setSidebarCollapsed(false)}
                className={`grid h-7 w-7 shrink-0 place-items-center rounded-md text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] ${
                  collapsed ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
                aria-label="Open sidebar"
                title="Open sidebar"
              >
                <Menu className="h-4 w-4" />
              </button>
              <span className="truncate text-[13px] font-medium text-[color:var(--fg)]">
                {pageTitle(pathname)}
              </span>
            </div>

            <Link
              href="/papers"
              className="hidden h-7 items-center gap-2 rounded-md border border-[color:var(--border)] bg-[color:var(--bg)] px-2 text-[12px] text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)] md:inline-flex"
            >
              <Search className="h-3.5 w-3.5" />
              Search papers
              <kbd className="rounded-[4px] border border-[color:var(--border)] px-1.5 font-mono text-[10px]">
                Cmd K
              </kbd>
            </Link>
          </div>

          <div className="sticky top-0 z-20 border-b border-[color:var(--border)] bg-[color:var(--bg-translucent)] px-3 py-2 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between">
              <Link href="/" className="flex items-center gap-2 text-[14px] font-semibold">
                <span className="grid h-7 w-7 place-items-center rounded-md bg-[color:var(--fg)] font-mono text-[12px] font-bold text-[color:var(--fg-on-fill)]">
                  E
                </span>
                Econ Papers
              </Link>
              <Link
                href="/papers"
                className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-[color:var(--border)]"
                aria-label="Search papers"
              >
                <Search className="h-4 w-4" />
              </Link>
            </div>
          </div>
          {children}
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
  return "Econ Papers";
}
