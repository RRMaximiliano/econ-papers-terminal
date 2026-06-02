import { FeedView } from "@/components/feed-view";
import { AppShell } from "@/components/shell";
import { paperListItems } from "@/lib/catalog";

export default function Home() {
  return (
    <AppShell>
      <FeedView papers={paperListItems()} />
    </AppShell>
  );
}
