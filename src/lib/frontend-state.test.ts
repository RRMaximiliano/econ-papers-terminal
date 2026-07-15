import { describe, expect, it } from "vitest";
import {
  catalogFiltersFromSearch,
  catalogFiltersToSearch,
  initialCatalogFilters,
} from "./catalog-filters";
import { mergeSavedPaperIds, parseSavedPaperIds, toggleSavedPaperId } from "./saved-state";
import {
  addSeenPaperId,
  parseSeenPaperIds,
  remainingPapers,
  removeSeenPaperId,
} from "./swipe-state";

describe("swipe review state", () => {
  it("sanitizes malformed, duplicate, and empty persisted IDs", () => {
    expect(parseSeenPaperIds("not json")).toEqual([]);
    expect(parseSeenPaperIds(JSON.stringify(["paper-1", " paper-1 ", "", 2]))).toEqual([
      "paper-1",
    ]);
  });

  it("retains the full catalog so a queue larger than 800 can finish", () => {
    const papers = Array.from({ length: 1_331 }, (_, index) => ({ id: `paper-${index}` }));
    let reviewedIds: string[] = [];

    for (const paper of papers) {
      reviewedIds = addSeenPaperId(reviewedIds, paper.id);
    }

    expect(reviewedIds).toHaveLength(papers.length);
    expect(reviewedIds[0]).toBe("paper-0");
    expect(remainingPapers(papers, reviewedIds, [])).toEqual([]);
  });

  it("removes an undone paper without disturbing the rest of the queue", () => {
    expect(removeSeenPaperId(["paper-1", "paper-2"], "paper-2")).toEqual(["paper-1"]);
  });
});

describe("saved-paper state", () => {
  it("recovers safely from corrupt storage and normalizes imports", () => {
    expect(parseSavedPaperIds("{")).toEqual([]);
    expect(mergeSavedPaperIds(["paper-1"], [" paper-2 ", "paper-1", null])).toEqual([
      "paper-1",
      "paper-2",
    ]);
  });

  it("toggles a saved paper deterministically", () => {
    expect(toggleSavedPaperId(["paper-1"], "paper-1")).toEqual([]);
    expect(toggleSavedPaperId([], "paper-1")).toEqual(["paper-1"]);
  });
});

describe("catalog filter URLs", () => {
  const datasets = ["CPS", "ACS"];
  const jelCodes = ["J21", "I20"];

  it("parses allowed values and rejects unknown values", () => {
    const params = new URLSearchParams(
      "q=labor&source=NBER&field=unknown&method=DiD&dataset=CPS&jel=J21&saved=1&sort=Title+A-Z",
    );

    expect(catalogFiltersFromSearch(params, datasets, jelCodes)).toEqual({
      ...initialCatalogFilters,
      query: "labor",
      source: "NBER",
      method: "DiD",
      dataset: "CPS",
      jel: "J21",
      savedOnly: true,
      sort: "Title A-Z",
    });
  });

  it("omits defaults and round-trips a composed filter URL", () => {
    expect(catalogFiltersToSearch(initialCatalogFilters)).toBe("");

    const filters = {
      ...initialCatalogFilters,
      query: " labor markets ",
      source: "CEPR" as const,
      savedOnly: true,
      sort: "Year" as const,
    };
    const search = catalogFiltersToSearch(filters);

    expect(search).toBe("?q=labor+markets&source=CEPR&saved=1&sort=Year");
    expect(catalogFiltersFromSearch(new URLSearchParams(search), datasets, jelCodes)).toEqual({
      ...filters,
      query: "labor markets",
    });
  });
});
