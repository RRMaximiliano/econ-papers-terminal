"use client";

import { useCallback, useEffect, useState } from "react";
import type { PaperListItem } from "@/lib/catalog-meta";

export function useListCatalog() {
  const [papers, setPapers] = useState<PaperListItem[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setStatus("loading"); setAttempt((value) => value + 1); }, []);

  useEffect(() => {
    let ignore = false;

    async function loadPapers() {
      try {
        const response = await fetch("/generated/list-catalog.json");
        if (!response.ok) throw new Error("Catalog request failed");
        const nextPapers = (await response.json()) as PaperListItem[];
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
  }, [attempt]);

  return { papers, status, retry };
}
