import { normalizePaperIds } from "./swipe-state";

export function parseSavedPaperIds(value: string | null) {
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

export function mergeSavedPaperIds(currentIds: readonly string[], incomingIds: readonly unknown[]) {
  return normalizePaperIds([...currentIds, ...incomingIds]);
}

export function removeSavedPaperIdFromList(ids: readonly string[], paperId: string) {
  const removedId = paperId.trim();
  return normalizePaperIds(ids).filter((id) => id !== removedId);
}

export function toggleSavedPaperId(ids: readonly string[], paperId: string) {
  const normalizedIds = normalizePaperIds(ids);
  const toggledId = paperId.trim();
  return normalizedIds.includes(toggledId)
    ? normalizedIds.filter((id) => id !== toggledId)
    : normalizePaperIds([...normalizedIds, toggledId]);
}
