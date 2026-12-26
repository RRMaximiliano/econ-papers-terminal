import assetVersions from "@/generated/asset-versions.json";
import type { ArchiveEntry, PaperListItem } from "./catalog-meta";

function cachedLoader<T>(name: keyof typeof assetVersions) {
  const url = `/generated/${name}.json?v=${assetVersions[name]}`;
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

export const loadList = cachedLoader<PaperListItem[]>("list-catalog");
export const loadAbstracts = cachedLoader<Record<string, string>>("abstracts");
export const loadArchive = cachedLoader<{ aliases: Record<string, string>; papers: ArchiveEntry[] }>("archive");
