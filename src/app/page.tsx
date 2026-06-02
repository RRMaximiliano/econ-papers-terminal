import { FeedView } from "@/components/feed-view";
import { AppShell } from "@/components/shell";
import { catalogSummary } from "@/lib/catalog";

export default function Home() {
  return (
    <AppShell>
      <FeedView summary={catalogSummary()} />
    </AppShell>
  );
}
