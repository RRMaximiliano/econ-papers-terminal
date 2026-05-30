import { FeedView } from "@/components/feed-view";
import { AppShell } from "@/components/shell";
import { sortedPapers } from "@/lib/catalog";

export default function Home() {
  return (
    <AppShell>
      <FeedView papers={sortedPapers()} />
    </AppShell>
  );
}
