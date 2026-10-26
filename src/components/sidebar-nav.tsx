"use client";

import {
  Activity,
  BookMarked,
  Database,
  FileText,
  FlaskConical,
  Gamepad2,
  History,
  Info,
  Library,
  Radio,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";

type SidebarCounts = {
  papers: number;
  sources: number;
  labor: number;
  publicFinance: number;
  education: number;
  did: number;
  iv: number;
  administrativeData: number;
  nber: number;
  cepr: number;
  wps: number;
};

type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  count?: string | number;
};

const homeItems: NavItem[] = [{ href: "/", label: "Feed", icon: Radio }];
const browseItems: NavItem[] = [
  { href: "/papers", label: "Papers", icon: FileText },
  { href: "/sources", label: "Sources", icon: Activity },
];
const personalItems: NavItem[] = [
  { href: "/saved", label: "Saved", icon: BookMarked },
  { href: "/game", label: "Paper Swipe", icon: Gamepad2 },
];
const projectItems: NavItem[] = [
  { href: "/project", label: "About project", icon: Info },
  { href: "/changelog", label: "Changelog", icon: History },
];

export function SidebarNav({ counts }: { counts: SidebarCounts }) {
  const searchParams = useSearchParams();
  return <SidebarNavLinks counts={counts} searchParams={searchParams} />;
}

export function SidebarNavFallback({ counts }: { counts: SidebarCounts }) {
  return <SidebarNavLinks counts={counts} searchParams={new URLSearchParams()} />;
}

function SidebarNavLinks({ counts, searchParams }: { counts: SidebarCounts; searchParams: Pick<URLSearchParams, "get" | "has"> }) {
  const pathname = usePathname();
  const lensItems: NavItem[] = [
    {
      href: "/papers?field=Labor",
      label: "Labor",
      icon: Library,
      count: counts.labor,
    },
    {
      href: "/papers?field=Public%20Finance",
      label: "Public Finance",
      icon: Library,
      count: counts.publicFinance,
    },
    {
      href: "/papers?field=Education",
      label: "Education",
      icon: Library,
      count: counts.education,
    },
    {
      href: "/papers?method=DiD",
      label: "DiD",
      icon: FlaskConical,
      count: counts.did,
    },
    {
      href: "/papers?method=IV",
      label: "IV",
      icon: FlaskConical,
      count: counts.iv,
    },
    {
      href: "/papers?dataset=Administrative%20data",
      label: "Administrative data",
      icon: Database,
      count: counts.administrativeData,
    },
  ];
  const sourceItems: NavItem[] = [
    {
      href: "/papers?source=NBER",
      label: "NBER",
      icon: Database,
      count: counts.nber,
    },
    {
      href: "/papers?source=CEPR",
      label: "CEPR",
      icon: Database,
      count: counts.cepr,
    },
    {
      href: "/papers?source=WPS",
      label: "World Bank WPS",
      icon: Database,
      count: counts.wps,
    },
  ];
  const browseWithCounts = browseItems.map((item) => {
    if (item.href === "/papers") {
      return { ...item, count: counts.papers };
    }
    if (item.href === "/sources") {
      return { ...item, count: counts.sources };
    }
    return item;
  });

  return (
    <nav className="min-h-0 flex-1 overflow-y-auto">
      <NavGroup items={homeItems} pathname={pathname} searchParams={searchParams} />
      <SectionLabel>Browse</SectionLabel>
      <NavGroup items={browseWithCounts} pathname={pathname} searchParams={searchParams} />
      <SectionLabel>Lenses</SectionLabel>
      <NavGroup items={lensItems} pathname={pathname} searchParams={searchParams} />
      <SectionLabel>Sources</SectionLabel>
      <NavGroup items={sourceItems} pathname={pathname} searchParams={searchParams} />
      <SectionLabel>Personal</SectionLabel>
      <NavGroup items={personalItems} pathname={pathname} searchParams={searchParams} />
      <SectionLabel>Project</SectionLabel>
      <NavGroup items={projectItems} pathname={pathname} searchParams={searchParams} />
    </nav>
  );
}

function NavGroup({
  items,
  pathname,
  searchParams,
}: {
  items: NavItem[];
  pathname: string;
  searchParams: Pick<URLSearchParams, "get" | "has">;
}) {
  return (
    <div className="space-y-0.5">
      {items.map((item) => (
        <SidebarLink
          key={item.href}
          item={item}
          active={isActive(item.href, pathname, searchParams)}
        />
      ))}
    </div>
  );
}

function SidebarLink({
  item,
  active,
}: {
  item: NavItem;
  active: boolean;
}) {
  const Icon = item.icon;
  const baseClass =
    "group flex h-[28px] items-center gap-2 rounded-md px-2 text-[14px] transition-colors hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]";
  const activeClass = active
    ? "bg-[color:var(--bg-active)] text-[color:var(--fg)]"
    : "text-[color:var(--fg-muted)]";

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${baseClass} ${activeClass}`}
    >
      <Icon
        className={`h-[15px] w-[15px] shrink-0 ${
          active ? "text-[color:var(--fg)]" : "text-[color:var(--fg-faint)]"
        }`}
      />
      <span className="min-w-0 flex-1 truncate">{item.label}</span>
      {item.count !== undefined ? (
        <span className="ml-auto min-w-[2ch] text-right font-mono text-[11px] tabular-nums text-[color:var(--fg-faint)]">
          {item.count}
        </span>
      ) : null}
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 pb-1 pt-5 font-mono text-[10.5px] uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
      {children}
    </div>
  );
}

function isActive(
  href: string,
  pathname: string,
  searchParams: Pick<URLSearchParams, "get" | "has">,
) {
  const target = new URL(href, "http://econ-papers.local");
  const targetParams = Array.from(target.searchParams.entries());

  if (target.pathname === "/papers" && targetParams.length === 0) {
    return pathname.startsWith("/papers/") || (pathname === "/papers" && !hasCatalogLens(searchParams));
  }

  if (target.pathname !== pathname) {
    return false;
  }

  if (targetParams.length === 0) {
    return true;
  }

  return targetParams.every(([key, value]) => searchParams.get(key) === value);
}

function hasCatalogLens(searchParams: Pick<URLSearchParams, "get" | "has">) {
  return ["source", "field", "method", "dataset", "jel", "saved"].some((key) =>
    searchParams.has(key),
  );
}
