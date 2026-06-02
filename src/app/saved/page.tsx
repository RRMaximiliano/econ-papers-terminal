import { SavedView } from "@/components/saved-view";
import { AppShell } from "@/components/shell";
import { paperListItems } from "@/lib/catalog";

export default function SavedPage() {
  return (
    <AppShell>
      <SavedView papers={paperListItems()} />
    </AppShell>
  );
}
