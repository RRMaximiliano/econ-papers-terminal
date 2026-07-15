import type { PaperSource } from "@/lib/catalog-shared";

const sourceClasses: Record<PaperSource, string> = {
  NBER: "bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]",
  CEPR: "bg-[color:var(--chip-blue-bg)] text-[color:var(--chip-blue-fg)]",
  WPS: "bg-[color:var(--chip-orange-bg)] text-[color:var(--chip-orange-fg)]",
  AER: "bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]",
  QJE: "bg-[color:var(--chip-purple-bg)] text-[color:var(--chip-purple-fg)]",
  JPE: "bg-[color:var(--chip-yellow-bg)] text-[color:var(--chip-yellow-fg)]",
  Econometrica: "bg-[color:var(--chip-pink-bg)] text-[color:var(--chip-pink-fg)]",
  ReStud: "bg-[color:var(--chip-brown-bg)] text-[color:var(--chip-brown-fg)]",
  "AEJ Applied": "bg-[color:var(--chip-blue-bg)] text-[color:var(--chip-blue-fg)]",
  "AEJ Policy": "bg-[color:var(--chip-purple-bg)] text-[color:var(--chip-purple-fg)]",
  "AEJ Macro": "bg-[color:var(--chip-gray-bg)] text-[color:var(--chip-gray-fg)]",
  "AEJ Micro": "bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]",
  "AER Insights": "bg-[color:var(--chip-red-bg)] text-[color:var(--chip-red-fg)]",
  JPubE: "bg-[color:var(--chip-orange-bg)] text-[color:var(--chip-orange-fg)]",
  JOLE: "bg-[color:var(--chip-green-bg)] text-[color:var(--chip-green-fg)]",
  EER: "bg-[color:var(--chip-blue-bg)] text-[color:var(--chip-blue-fg)]",
  JDE: "bg-[color:var(--chip-brown-bg)] text-[color:var(--chip-brown-fg)]",
  EJ: "bg-[color:var(--chip-yellow-bg)] text-[color:var(--chip-yellow-fg)]",
  ReStat: "bg-[color:var(--chip-purple-bg)] text-[color:var(--chip-purple-fg)]",
};

export function SourceChip({ source }: { source: PaperSource }) {
  return (
    <span
      className={`inline-flex h-[18px] items-center rounded-[3px] px-[5px] text-[11px] font-medium leading-none ${sourceClasses[source]}`}
    >
      {source}
    </span>
  );
}

export function ReasonChip({ children }: { children: React.ReactNode }) {
  return (
    <span className="inline-flex h-[18px] items-center rounded-[3px] bg-[color:var(--chip-default-bg)] px-[5px] text-[11px] font-medium leading-none text-[color:var(--chip-default-fg)]">
      {children}
    </span>
  );
}
