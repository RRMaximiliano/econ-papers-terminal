"use client";

import { Star } from "lucide-react";
import { useSyncExternalStore } from "react";

export const savedPapersStorageKey = "econ-papers-terminal:saved";

function parseSaved(value: string | null) {
  if (!value) {
    return new Set<string>();
  }

  try {
    const parsed = JSON.parse(value);
    return new Set<string>(Array.isArray(parsed) ? parsed.filter(isString) : []);
  } catch {
    return new Set<string>();
  }
}

function isString(value: unknown): value is string {
  return typeof value === "string";
}

function readSaved() {
  if (typeof window === "undefined") {
    return new Set<string>();
  }

  return parseSaved(window.localStorage.getItem(savedPapersStorageKey));
}

export function savePaperId(paperId: string) {
  const next = readSaved();
  next.add(paperId);
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
  window.dispatchEvent(new Event("saved-papers-change"));
}

export function removeSavedPaperId(paperId: string) {
  const next = readSaved();
  next.delete(paperId);
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
  window.dispatchEvent(new Event("saved-papers-change"));
}

export function getSavedPaperIds() {
  return Array.from(readSaved());
}

export function importSavedPaperIds(ids: string[]) {
  const next = readSaved();
  for (const id of ids) {
    if (typeof id === "string" && id.trim()) {
      next.add(id.trim());
    }
  }
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
  window.dispatchEvent(new Event("saved-papers-change"));
  return next.size;
}

function getSavedSnapshot() {
  if (typeof window === "undefined") {
    return "[]";
  }

  return window.localStorage.getItem(savedPapersStorageKey) ?? "[]";
}

function subscribeSaved(callback: () => void) {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  window.addEventListener("storage", callback);
  window.addEventListener("saved-papers-change", callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener("saved-papers-change", callback);
  };
}

export function SaveButton({ paperId }: { paperId: string }) {
  const snapshot = useSyncExternalStore(subscribeSaved, getSavedSnapshot, () => "[]");
  const saved = parseSaved(snapshot).has(paperId);

  function toggleSaved() {
    const next = readSaved();
    if (next.has(paperId)) {
      next.delete(paperId);
    } else {
      next.add(paperId);
    }

    window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(Array.from(next)));
    window.dispatchEvent(new Event("saved-papers-change"));
  }

  return (
    <button
      type="button"
      onClick={toggleSaved}
      className="inline-flex h-7 w-7 items-center justify-center rounded-md text-[color:var(--fg-faint)] transition hover:bg-[color:var(--bg-hover)] hover:text-[color:var(--fg)]"
      aria-label={saved ? "Remove saved paper" : "Save paper"}
      title={saved ? "Remove saved paper" : "Save paper"}
    >
      <Star
        className="h-3.5 w-3.5"
        fill={saved ? "currentColor" : "none"}
        strokeWidth={1.8}
      />
    </button>
  );
}

export function useSavedPapers() {
  const snapshot = useSyncExternalStore(subscribeSaved, getSavedSnapshot, () => "[]");
  return Array.from(parseSaved(snapshot));
}
