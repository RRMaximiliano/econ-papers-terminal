import { Suspense } from "react";
import { LoadingRows } from "@/components/loading-rows";
import { PapersBrowser } from "@/components/papers-browser";
import {
  allDatasets,
  allJelCodes,
  catalogSummary,
} from "@/lib/catalog-stats";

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
