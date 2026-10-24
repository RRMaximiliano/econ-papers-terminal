"use client";

import { useEffect, useState } from "react";
import type { PaperListItem } from "@/lib/catalog-shared";

export function useListCatalog() {
  const [papers, setPapers] = useState<PaperListItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let ignore = false;

    async function loadPapers() {
      const response = await fetch("/generated/list-catalog.json");
      if (!response.ok) {
        if (!ignore) {
          setLoading(false);
        }
        return;
      }

      const nextPapers = (await response.json()) as PaperListItem[];
      if (!ignore) {
        setPapers(nextPapers);
        setLoading(false);
      }
    }

    void loadPapers();

    return () => {
      ignore = true;
    };
  }, []);

  return { papers, loading };
}
