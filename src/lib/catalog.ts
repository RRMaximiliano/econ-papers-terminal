import related from "@/generated/related.json";
import archive from "@/generated/archive.json";
import aliases from "@/generated/aliases.json";
import type { ArchiveEntry } from "./catalog-meta";
import catalog from "@/generated/catalog.json";
import type { Paper } from "./catalog-meta";

// Client components must import from "./catalog-meta" so the full catalog JSON stays out of browser bundles.
export * from "./catalog-meta";

export const papers = catalog.papers as Paper[];
export function getPaper(id: string) {
  return papers.find((paper) => paper.id === id);
}

export function resolvePaper(id: string):
  | { kind: "current"; paper: Paper }
  | { kind: "alias"; targetId: string }
  | { kind: "archived"; entry: ArchiveEntry }
  | null {
  const paper = getPaper(id);
  if (paper) return { kind: "current", paper };
  const targetId = (aliases as Record<string, string>)[id];
  if (targetId) return { kind: "alias", targetId };
  const entry = (archive.papers as ArchiveEntry[]).find(entry => entry.id === id);
  return entry ? { kind: "archived", entry } : null;
}

export function getRelatedIds(id: string): string[] {
  return (related as Record<string, string[]>)[id] ?? [];
}
