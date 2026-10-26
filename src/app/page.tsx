import { FeedView } from "@/components/feed-view";
import initialPapers from "@/generated/feed-initial.json";
import type { PaperListItem } from "@/lib/catalog-meta";
import { catalogSummary, facetCounts, firstSeenCounts } from "@/lib/catalog-stats";

export default function Home() {
  return <FeedView summary={catalogSummary()} initialPapers={initialPapers as PaperListItem[]} facetCounts={facetCounts} firstSeenCounts={firstSeenCounts} />;
}
