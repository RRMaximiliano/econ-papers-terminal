import { SavedView } from "@/components/saved-view";
import { AppShell } from "@/components/shell";
import { sortedPapers } from "@/lib/catalog";

export default function SavedPage() {
  return (
    <AppShell>
      <SavedView papers={sortedPapers()} />
    </AppShell>
  );
}
