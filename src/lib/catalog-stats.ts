import stats from "@/generated/catalog-stats.json";
import { sources } from "./catalog-meta";

export const catalogSummary = () => ({
  totalPapers: stats.totalPapers,
  totalSources: sources.length,
  latestDate: stats.latestDate,
  latestDateCount: stats.latestDateCount,
});
export const allDatasets = () => stats.datasets;
export const allJelCodes = () => stats.jelCodes;

export const facetCounts = stats.facetCounts;

export const allTopics = () => stats.topics;
export const jelPaperCount = stats.jelPaperCount;

export const firstSeenCounts = stats.firstSeenCounts;
