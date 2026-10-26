import type { MetadataRoute } from "next";
import { papers } from "@/lib/catalog";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = "https://econ-papers-terminal.app";

  return [
    ...["/", "/papers", "/sources", "/project", "/changelog", "/game"].map(
      (path) => ({ url: `${baseUrl}${path}` }),
    ),
    ...papers.map((paper) => ({
      url: `${baseUrl}/papers/${encodeURIComponent(paper.id)}`,
      lastModified: paper.date,
    })),
  ];
}
