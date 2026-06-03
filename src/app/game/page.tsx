import { PaperSwipeGame } from "@/components/paper-swipe-game";
import { AppShell } from "@/components/shell";
import { sortedPapers } from "@/lib/catalog";

export default function GamePage() {
  return (
    <AppShell>
      <PaperSwipeGame initialPapers={sortedPapers()} />
    </AppShell>
  );
}
