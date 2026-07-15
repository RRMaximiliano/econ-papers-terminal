"use client";

import { Star } from "lucide-react";
import { useSyncExternalStore } from "react";
import {
  mergeSavedPaperIds,
  parseSavedPaperIds,
  removeSavedPaperIdFromList,
  toggleSavedPaperId,
} from "@/lib/saved-state";

export const savedPapersStorageKey = "econ-papers-terminal:saved";

function readSaved() {
  if (typeof window === "undefined") {
    return [];
  }

  return parseSavedPaperIds(window.localStorage.getItem(savedPapersStorageKey));
}

function writeSaved(ids: string[]) {
  window.localStorage.setItem(savedPapersStorageKey, JSON.stringify(ids));
  window.dispatchEvent(new Event("saved-papers-change"));
}

export function savePaperId(paperId: string) {
  writeSaved(mergeSavedPaperIds(readSaved(), [paperId]));
}

export function removeSavedPaperId(paperId: string) {
  writeSaved(removeSavedPaperIdFromList(readSaved(), paperId));
}

export function getSavedPaperIds() {
  return readSaved();
}

export function importSavedPaperIds(ids: string[]) {
  const next = mergeSavedPaperIds(readSaved(), ids);
  writeSaved(next);
  return next.length;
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
  const saved = parseSavedPaperIds(snapshot).includes(paperId);

  function toggleSaved() {
    writeSaved(toggleSavedPaperId(readSaved(), paperId));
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
  return parseSavedPaperIds(snapshot);
}
