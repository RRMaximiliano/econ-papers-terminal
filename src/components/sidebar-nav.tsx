"use client";

import {
  Activity,
  BookMarked,
  Database,
  FileText,
  FlaskConical,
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
  detail: string;
  icon: LucideIcon;
  count?: string | number;
};

const primaryItems: NavItem[] = [
  { href: "/", label: "Feed", detail: "Daily radar", icon: Radio },
  { href: "/papers", label: "Papers", detail: "Full catalog", icon: FileText },
  { href: "/sources", label: "Sources", detail: "Ingestion map", icon: Activity },
  { href: "/saved", label: "Saved", detail: "Local queue", icon: BookMarked },
];

export function SidebarNav({ counts }: { counts: SidebarCounts }) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lensItems: NavItem[] = [
    {
      href: "/papers?field=Labor",
      label: "Labor",
      detail: "Field",
      icon: Library,
      count: counts.labor,
    },
    {
      href: "/papers?field=Public%20Finance",
      label: "Public Finance",
      detail: "Field",
      icon: Library,
      count: counts.publicFinance,
    },
    {
      href: "/papers?field=Education",
      label: "Education",
      detail: "Field",
      icon: Library,
      count: counts.education,
    },
    {
      href: "/papers?method=DiD",
      label: "DiD",
      detail: "Method",
      icon: FlaskConical,
      count: counts.did,
    },
    {
      href: "/papers?method=IV",
      label: "IV",
      detail: "Method",
      icon: FlaskConical,
      count: counts.iv,
    },
    {
      href: "/papers?dataset=Administrative%20data",
      label: "Administrative data",
      detail: "Dataset",
      icon: Database,
      count: counts.administrativeData,
    },
  ];
  const sourceItems: NavItem[] = [
    {
      href: "/papers?source=NBER",
      label: "NBER",
      detail: "Working papers",
      icon: Database,
      count: counts.nber,
    },
    {
      href: "/papers?source=CEPR",
      label: "CEPR",
      detail: "Discussion papers",
      icon: Database,
      count: counts.cepr,
    },
    {
      href: "/papers?source=WPS",
      label: "World Bank WPS",
      detail: "Policy research",
      icon: Database,
      count: counts.wps,
    },
  ];
  const primaryWithCounts = primaryItems.map((item) => {
    if (item.href === "/papers") {
      return { ...item, count: counts.papers };
    }
    if (item.href === "/sources") {
      return { ...item, count: counts.sources };
    }
    return item;
  });

  return (
    <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
      <NavGroup
        items={primaryWithCounts}
        pathname={pathname}
        searchParams={searchParams}
      />
      <SectionLabel>Quick lenses</SectionLabel>
      <NavGroup items={lensItems} pathname={pathname} searchParams={searchParams} compact />
      <SectionLabel>Source filters</SectionLabel>
      <NavGroup items={sourceItems} pathname={pathname} searchParams={searchParams} compact />
    </nav>
  );
}

function NavGroup({
  items,
  pathname,
  searchParams,
  compact = false,
}: {
  items: NavItem[];
  pathname: string;
  searchParams: ReturnType<typeof useSearchParams>;
  compact?: boolean;
}) {
  return (
    <div className={compact ? "space-y-0.5" : "space-y-1"}>
      {items.map((item) => (
        <SidebarLink
          key={item.href}
          item={item}
          active={isActive(item.href, pathname, searchParams)}
          compact={compact}
        />
      ))}
    </div>
  );
}

function SidebarLink({
  item,
  active,
  compact,
}: {
  item: NavItem;
  active: boolean;
  compact: boolean;
}) {
  const Icon = item.icon;
  const baseClass =
    "group flex items-center gap-2 rounded-md px-2 transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]";
  const activeClass = active
    ? "bg-[color:var(--bg-active)] text-[color:var(--fg)]"
    : "text-[color:var(--fg-muted)]";

  return (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={`${baseClass} ${activeClass} ${compact ? "min-h-7 py-1" : "min-h-9 py-1.5"}`}
    >
      <Icon
        className={`h-3.5 w-3.5 shrink-0 ${
          active ? "text-[color:var(--fg)]" : "text-[color:var(--fg-faint)]"
        }`}
      />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-medium leading-none">{item.label}</span>
        {!compact ? (
          <span className="mt-1 block truncate text-[10.5px] leading-none text-[color:var(--fg-faint)]">
            {item.detail}
          </span>
        ) : null}
      </span>
      {item.count !== undefined ? (
        <span className="rounded-[4px] bg-[color:var(--chip-default-bg)] px-1.5 py-0.5 font-mono text-[10px] leading-none text-[color:var(--fg-faint)]">
          {item.count}
        </span>
      ) : null}
    </Link>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="px-2 pb-1 pt-4 text-[10px] font-semibold uppercase tracking-[0.08em] text-[color:var(--fg-faint)]">
      {children}
    </div>
  );
}

function isActive(
  href: string,
  pathname: string,
  searchParams: ReturnType<typeof useSearchParams>,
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

function hasCatalogLens(searchParams: ReturnType<typeof useSearchParams>) {
  return ["source", "field", "method", "dataset", "jel", "saved"].some((key) =>
    searchParams.has(key),
  );
}
