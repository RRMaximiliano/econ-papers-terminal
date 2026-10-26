"use client";

import { useCallback, useEffect, useState } from "react";
import type { PaperListItem } from "@/lib/catalog-meta";
import { loadList, loadAbstracts } from "@/lib/client-data";

export function useListCatalog({ enabled = true }: { enabled?: boolean } = {}) {
  const [papers, setPapers] = useState<PaperListItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setStatus("loading"); setAttempt((value) => value + 1); }, []);

  useEffect(() => {
    if (!enabled) return;
    let ignore = false;

    async function loadPapers() {
      try {
        const nextPapers = await loadList();
        if (!ignore) {
          setPapers(nextPapers);
          setStatus("ready");
        }
      } catch {
        if (!ignore) setStatus("error");
      }
    }

    void loadPapers();

    return () => {
      ignore = true;
    };
  }, [attempt, enabled]);

  return enabled ? { papers, status, retry } : { papers: [], status: "idle" as const, retry };
}

export function useAbstracts() {
  const [abstracts, setAbstracts] = useState<Record<string, string>>({});
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setStatus("loading"); setAttempt(value => value + 1); }, []);
  useEffect(() => {
    let ignore = false;
    void loadAbstracts().then(data => {
      if (!ignore) { setAbstracts(data); setStatus("ready"); }
    }).catch(() => { if (!ignore) setStatus("error"); });
    return () => { ignore = true; };
  }, [attempt]);
  return { abstracts, status, retry };
}
