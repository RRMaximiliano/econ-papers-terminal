import { FeedView } from "@/components/feed-view";
import { catalogSummary } from "@/lib/catalog";

export default function Home() {
  return <FeedView summary={catalogSummary()} />;
}
