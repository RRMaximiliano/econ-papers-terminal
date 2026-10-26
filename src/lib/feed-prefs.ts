"use client";

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { fields, methods, sources, type PaperField, type PaperMethod, type PaperSource } from "@/lib/catalog-meta";
import { safeGetItem, safeSetItem } from "@/lib/safe-storage";

type FeedPrefs = { fields: PaperField[]; methods: PaperMethod[]; sources: PaperSource[] };
type FeedVisit = { previous: string | null; current: string };
const prefsKey = "econ-papers-terminal:feed-prefs";
const visitKey = "econ-papers-terminal:feed-visit";
const changeEvent = "feed-memory-change";
const emptyPrefs: FeedPrefs = { fields: [], methods: [], sources: [] };
function subscribe(callback: () => void) {
  window.addEventListener("storage", callback);
  window.addEventListener(changeEvent, callback);
  return () => {
    window.removeEventListener("storage", callback);
    window.removeEventListener(changeEvent, callback);
  };
}
function write(key: string, value: unknown) {
  safeSetItem(key, JSON.stringify(value));
  window.dispatchEvent(new Event(changeEvent));
}
function parse(raw: string | null): unknown {
  try { return raw ? JSON.parse(raw) : null; } catch { return null; }
}
function known<T extends string>(value: unknown, allowed: T[]): T[] {
  return Array.isArray(value) ? [...new Set(value.filter((item): item is T => typeof item === "string" && allowed.includes(item as T)))] : [];
}
function parsePrefs(raw: string | null): FeedPrefs {
  const value = parse(raw);
  if (!value || typeof value !== "object") return emptyPrefs;
  const record = value as Record<string, unknown>;
  return { fields: known(record.fields, fields), methods: known(record.methods, methods), sources: known(record.sources, sources) };
}
const isoTimestamp = (value: unknown): value is string =>
  typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
  Number.isFinite(Date.parse(value));
function parseVisit(raw: string | null): FeedVisit | null {
  const value = parse(raw);
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  return isoTimestamp(record.current) && (record.previous === null || isoTimestamp(record.previous))
    ? { previous: record.previous, current: record.current } : null;
}
const prefsSnapshot = () => safeGetItem(prefsKey);
const visitSnapshot = () => safeGetItem(visitKey);
// Stable raw snapshots avoid allocating objects during React snapshot reads.
// Null decodes to empty preferences and no previous visit during SSR/hydration.
const serverSnapshot = () => null;
export function useFeedPrefs() {
  const raw = useSyncExternalStore(subscribe, prefsSnapshot, serverSnapshot);
  const prefs = useMemo(() => parsePrefs(raw), [raw]);
  return { prefs, setPrefs: (next: FeedPrefs) => write(prefsKey, next) };
}
export function useFeedVisit() {
  const raw = useSyncExternalStore(subscribe, visitSnapshot, serverSnapshot);
  const visit = useMemo(() => parseVisit(raw), [raw]);
  useEffect(() => {
    const existing = parseVisit(safeGetItem(visitKey));
    const now = new Date();
    if (!existing || now.getTime() - Date.parse(existing.current) > 6 * 60 * 60 * 1000) {
      write(visitKey, { previous: existing?.current ?? null, current: now.toISOString() });
    }
  }, []);
  return { visit, markAllSeen: () => {
    const current = parseVisit(safeGetItem(visitKey));
    if (current) write(visitKey, { ...current, previous: current.current });
  } };
}
