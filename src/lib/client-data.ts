import type { ArchiveEntry, PaperListItem } from "./catalog-meta";

function cachedLoader<T>(url: string) {
  let promise: Promise<T> | undefined;
  return () => {
    if (!promise) {
      promise = fetch(url).then(response => {
        if (!response.ok) throw new Error(`Data request failed: ${url}`);
        return response.json() as Promise<T>;
      }).catch(error => {
        promise = undefined;
        throw error;
      });
    }
    return promise;
  };
}

export const loadList = cachedLoader<PaperListItem[]>("/generated/list-catalog.json");
export const loadAbstracts = cachedLoader<Record<string, string>>("/generated/abstracts.json");
export const loadArchive = cachedLoader<{ aliases: Record<string, string>; papers: ArchiveEntry[] }>("/generated/archive.json");
