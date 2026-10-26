import { Suspense } from "react";
import { LoadingRows, PapersBrowser } from "@/components/papers-browser";
import {
  allDatasets,
  allJelCodes,
  catalogSummary,
} from "@/lib/catalog";

export default function PapersPage() {
  return (
    <Suspense fallback={<LoadingRows />}>
      <PapersBrowser
        summary={catalogSummary()}
        datasets={allDatasets()}
        jelCodes={allJelCodes()}
      />
    </Suspense>
  );
}
