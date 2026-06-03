import { PaperSwipeGame } from "@/components/paper-swipe-game";
import { AppShell } from "@/components/shell";
import type { Paper } from "@/lib/catalog";
import { sortedPapers } from "@/lib/catalog";

export const dynamic = "force-dynamic";

export default function GamePage() {
  return (
    <AppShell>
      <PaperSwipeGame initialPapers={shufflePapers(sortedPapers())} />
    </AppShell>
  );
}

function shufflePapers(papers: Paper[]) {
  const shuffled = [...papers];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[randomIndex]] = [shuffled[randomIndex], shuffled[index]];
  }
  return shuffled;
}
