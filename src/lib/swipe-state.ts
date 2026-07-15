export function normalizePaperIds(values: readonly unknown[]) {
  const ids = new Set<string>();
  for (const value of values) {
    if (typeof value === "string" && value.trim()) {
      ids.add(value.trim());
    }
  }
  return Array.from(ids);
}

export function parseSeenPaperIds(value: string | null) {
  if (!value) {
    return [];
  }

  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? normalizePaperIds(parsed) : [];
  } catch {
    return [];
  }
}

export function addSeenPaperId(ids: readonly string[], paperId: string) {
  return normalizePaperIds([...ids, paperId]);
}

export function removeSeenPaperId(ids: readonly string[], paperId: string) {
  const removedId = paperId.trim();
  return normalizePaperIds(ids).filter((id) => id !== removedId);
}

export function remainingPapers<T extends { id: string }>(
  papers: readonly T[],
  reviewedIds: readonly string[],
  savedIds: readonly string[],
) {
  const reviewed = new Set(reviewedIds);
  const saved = new Set(savedIds);
  return papers.filter((paper) => !reviewed.has(paper.id) && !saved.has(paper.id));
}
