/**
 * Pure helpers extracted from scripts/ingest-nber-cepr.mjs.
 * No imports, no process.env, no fetch, no top-level side effects.
 */

// ---------------------------------------------------------------------------
// Tiny utilities
// ---------------------------------------------------------------------------

export function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

export function uniqueBy(values, keyFn) {
  const seen = new Set();
  return values.filter((value) => {
    const key = keyFn(value);
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}

// ---------------------------------------------------------------------------
// Text normalisation helpers
// ---------------------------------------------------------------------------

export function decodeHtml(value = "") {
  return value
    .replaceAll("&amp;", "&")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", "\"")
    .replaceAll("&#039;", "'")
    .replaceAll("&apos;", "'")
    .replaceAll("&nbsp;", " ")
    .replaceAll("&rsquo;", "'")
    .replaceAll("&lsquo;", "'")
    .replaceAll("&ldquo;", "\"")
    .replaceAll("&rdquo;", "\"")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

export function stripHtml(value = "") {
  return decodeHtml(value.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeComparableText(value = "") {
  return stripHtml(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

export function normalizeAscii(value = "") {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();
}

export function normalizeDoi(value = "") {
  return String(value)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}

export function slugify(value = "") {
  return normalizeAscii(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

export function titleKey(title = "") {
  return normalizeAscii(title)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|and|of|in|for|to|from|with|on|by|at)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function firstAuthorKey(authors = []) {
  const rawFirstAuthor = normalizeAscii(authors[0] ?? "");
  const [familyName] = rawFirstAuthor.split(",");
  if (rawFirstAuthor.includes(",") && familyName) {
    return familyName
      .replace(/[^a-z0-9\s-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  const firstAuthor = rawFirstAuthor
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const parts = firstAuthor.split(/\s+/).filter(Boolean);
  return parts.at(-1) ?? "";
}

// ---------------------------------------------------------------------------
// XML / HTML extraction helpers
// ---------------------------------------------------------------------------

export function allMatches(text, regex) {
  return Array.from(text.matchAll(regex), (match) => decodeHtml(match[1]));
}

export function firstMatch(text, regex) {
  return decodeHtml(text.match(regex)?.[1] ?? "");
}

export function extractXml(node, tagName) {
  return stripHtml(
    firstMatch(node, new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i")),
  );
}

export function extractRssItems(xml) {
  return Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/gi), (match) => match[1]);
}

export function extractMeta(html, name) {
  return firstMatch(
    html,
    new RegExp(`<meta\\s+name=["']${name}["']\\s+content=["']([^"']*)["']\\s*/?>`, "i"),
  );
}

export function extractAllMeta(html, name) {
  return allMatches(
    html,
    new RegExp(`<meta\\s+name=["']${name}["']\\s+content=["']([^"']*)["']\\s*/?>`, "gi"),
  ).map(stripHtml);
}

// ---------------------------------------------------------------------------
// URL sanitizer
// ---------------------------------------------------------------------------

export function sanitizeExternalUrl(value) {
  if (typeof value !== "string") {
    return "";
  }
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : "";
}

// ---------------------------------------------------------------------------
// Date parsers
// ---------------------------------------------------------------------------

export function parseDate(publicationDate, displayDate, context = "") {
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(publicationDate)) {
    return publicationDate.replaceAll("/", "-");
  }

  const match = /^(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?\s+(\d{4})$/i.exec(String(displayDate ?? "").trim());
  if (match) {
    const months = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };
    return `${match[2]}-${months[match[1].slice(0, 3).toLowerCase()]}-01`;
  }

  const today = new Date().toISOString().slice(0, 10);
  console.warn(
    `parseDate: unparseable date — publicationDate=${JSON.stringify(publicationDate)} displayDate=${JSON.stringify(displayDate)}${context ? ` context=${context}` : ""}; falling back to today (${today})`,
  );
  return today;
}

export function parseCrossrefDate(item, today = new Date().toISOString().slice(0, 10), context = "") {
  const parts =
    item.published?.["date-parts"]?.[0] ??
    item["published-online"]?.["date-parts"]?.[0] ??
    item["published-print"]?.["date-parts"]?.[0] ??
    item.issued?.["date-parts"]?.[0] ??
    [];
  const [year, month = 1, day = 1] = parts;

  if (!year) {
    console.warn(
      `parseCrossrefDate: unparseable date — date-parts=${JSON.stringify(parts)}${context ? ` context=${context}` : ""}; falling back to today (${today})`,
    );
    return today;
  }

  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

export function parseWorldBankDate(docdt, context = "") {
  if (typeof docdt === "string" && /^\d{4}-\d{2}-\d{2}/.test(docdt)) {
    return docdt.slice(0, 10);
  }

  const today = new Date().toISOString().slice(0, 10);
  console.warn(
    `parseWorldBankDate: unparseable date — docdt=${JSON.stringify(docdt)}${context ? ` context=${context}` : ""}; falling back to today (${today})`,
  );
  return today;
}

export function parseRssDate(pubDate, today = new Date().toISOString().slice(0, 10), context = "") {
  const parsed = Date.parse(pubDate);
  if (Number.isNaN(parsed)) {
    console.warn(
      `parseRssDate: unparseable date — pubDate=${JSON.stringify(pubDate)}${context ? ` context=${context}` : ""}; falling back to today (${today})`,
    );
    return today;
  }

  return new Date(parsed).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------------------
// Tagging helpers
// ---------------------------------------------------------------------------

// Keyword-derived topics are separate from source-provided JEL classifications.
export const topicRules = [
  { label: "Schools", pattern: /\b(school|schools|test scores?|students?)\b/i },
  { label: "Educational attainment", pattern: /\b(college enrollment|enrollment|degree|degrees|attainment)\b/i },
  { label: "Higher education", pattern: /\b(college|university|community college)\b/i },
  { label: "Education inequality", pattern: /\b(education inequality|school finance)\b/i },
  { label: "Employment", pattern: /\b(employment|labor market|workers?|jobs?)\b/i },
  { label: "Labor supply", pattern: /\b(hours|labor supply|work so much)\b/i },
  { label: "Human capital", pattern: /\b(human capital|skills?|training|degrees?)\b/i },
  { label: "Wages", pattern: /\b(wage|wages|earnings|income)\b/i },
  { label: "Unemployment", pattern: /\b(unemployment|job search)\b/i },
  { label: "Labor policy", pattern: /\b(youth employment|training programme|training program|employment policy)\b/i },
  { label: "Income taxes", pattern: /\b(income tax|labor supply and tax|taxation|taxes)\b/i },
  { label: "Education spending", pattern: /\b(government spending|public spending|education spending)\b/i },
  { label: "Public debt", pattern: /\b(government debt|public debt|municipal bond|borrowing costs?)\b/i },
  { label: "Inflation", pattern: /\b(inflation|cpi|price index)\b/i },
  { label: "Fiscal policy", pattern: /\b(fiscal policy|government debt)\b/i },
  { label: "Political economy", pattern: /\b(election|elections|political economy)\b/i },
  { label: "Law and regulation", pattern: /\b(judicial|law|regulation)\b/i },
];

export function compileTaggingRules(raw) {
  const required = ["fields", "methods", "datasets", "outcomes", "geography"];
  for (const key of required) {
    if (!Array.isArray(raw?.[key]) || raw[key].length === 0) {
      throw new Error(`tagging-rules.json: missing or empty "${key}"`);
    }
  }
  return Object.fromEntries(
    required.map((key) => [
      key,
      raw[key].map(({ tag, pattern }) => {
        if (typeof tag !== "string" || typeof pattern !== "string") {
          throw new Error(`tagging-rules.json: bad entry in "${key}"`);
        }
        return { tag, pattern: new RegExp(pattern, "i") };
      }),
    ]),
  );
}

export function tagWithRules(text, ruleSet) {
  return ruleSet.filter((rule) => rule.pattern.test(text)).map((rule) => rule.tag);
}

export function inferTopics(text) {
  return topicRules.filter((rule) => rule.pattern.test(text)).map((rule) => rule.label);
}

// ---------------------------------------------------------------------------
// Paper identity / dedup cluster
// ---------------------------------------------------------------------------

export function identifiersForPaper(paper) {
  const versionDoi = paper.versions.find((version) => version.sourceId?.includes("/"))?.sourceId;
  const doi = normalizeDoi(paper.identifiers?.doi ?? versionDoi ?? "");

  return {
    doi: doi || undefined,
    titleKey: paper.identifiers?.titleKey ?? titleKey(paper.title),
    firstAuthorKey: paper.identifiers?.firstAuthorKey ?? firstAuthorKey(paper.authors),
    sourceIds: unique([
      ...(paper.identifiers?.sourceIds ?? []),
      ...paper.versions.map((version) => version.sourceId),
    ]),
  };
}

export function matchKeysForPaper(paper) {
  const identifiers = identifiersForPaper(paper);
  return unique([
    identifiers.doi ? `doi:${identifiers.doi}` : "",
    identifiers.titleKey && identifiers.firstAuthorKey
      ? `title-author:${identifiers.titleKey}:${identifiers.firstAuthorKey}`
      : "",
  ]);
}

export function choosePrimaryPaper(group) {
  return [...group].sort((a, b) => {
    const abstractDelta = b.abstract.length - a.abstract.length;
    if (Math.abs(abstractDelta) > 120) {
      return abstractDelta;
    }

    return b.date.localeCompare(a.date);
  })[0];
}

export function canonicalIdForGroup(group, primary, identifiers) {
  if (group.length === 1) {
    return primary.id;
  }

  if (identifiers.doi) {
    return `paper-${slugify(identifiers.doi)}`;
  }

  return `paper-${slugify(`${primary.title}-${firstAuthorKey(primary.authors)}`)}`;
}

export function mergePaperGroup(group) {
  const primary = choosePrimaryPaper(group);
  const identifiers = group.reduce(
    (accumulator, paper) => {
      const paperIdentifiers = identifiersForPaper(paper);
      return {
        doi: accumulator.doi ?? paperIdentifiers.doi,
        titleKey: accumulator.titleKey ?? paperIdentifiers.titleKey,
        firstAuthorKey: accumulator.firstAuthorKey ?? paperIdentifiers.firstAuthorKey,
        sourceIds: unique([...accumulator.sourceIds, ...paperIdentifiers.sourceIds]),
      };
    },
    { doi: undefined, titleKey: undefined, firstAuthorKey: undefined, sourceIds: [] },
  );
  const versions = uniqueBy(
    group.flatMap((paper) => paper.versions),
    (version) => `${version.source}:${version.sourceId ?? version.url}`,
  ).sort((a, b) => b.date.localeCompare(a.date));
  const sourceChips = unique(versions.map((version) => version.source));
  const fields = unique(group.flatMap((paper) => paper.fields));
  const methods = unique(group.flatMap((paper) => paper.methods));
  const datasets = unique(group.flatMap((paper) => paper.datasets));
  const outcomes = unique(group.flatMap((paper) => paper.outcomes));
  const geography = unique(group.flatMap((paper) => paper.geography));
  const topics = unique(group.flatMap((paper) => paper.topics ?? []));
  const jelCodes = unique(group.flatMap((paper) => paper.jelCodes));
  const reasonChips = unique([
    ...sourceChips,
    ...fields.slice(0, 2),
    ...methods.filter((method) => method !== "Descriptive").slice(0, 2),
    ...datasets.slice(0, 1),
    ...group
      .flatMap((paper) => paper.reasonChips)
      .filter((chip) => chip === "PDF link" || chip === "New"),
  ]);

  return {
    ...primary,
    id: canonicalIdForGroup(group, primary, identifiers),
    date: versions[0]?.date ?? primary.date,
    year: Number((versions[0]?.date ?? primary.date).slice(0, 4)),
    fields,
    methods,
    datasets,
    outcomes,
    geography,
    topics,
    jelCodes,
    reasonChips,
    versions,
    identifiers,
    sourceNote:
      group.length === 1
        ? primary.sourceNote
        : `Canonical paper dossier merged from ${sourceChips.join(", ")} records using DOI/title-author matching. Field, method, dataset, outcome, geography, and topic chips are deterministic dictionary tags, not source-provided classifications.`,
  };
}

export function canonicalizePapers(papers) {
  const groups = [];
  const keyToGroupIndex = new Map();

  for (const paper of papers) {
    const keys = matchKeysForPaper(paper);
    const groupIndexes = Array.from(new Set(keys.map((key) => keyToGroupIndex.get(key))))
      .filter((index) => index !== undefined)
      .sort((a, b) => a - b);

    if (groupIndexes.length === 0) {
      const index = groups.length;
      groups.push([paper]);
      keys.forEach((key) => keyToGroupIndex.set(key, index));
      continue;
    }

    const targetIndex = groupIndexes[0];
    groups[targetIndex].push(paper);

    for (const duplicateIndex of groupIndexes.slice(1).sort((a, b) => b - a)) {
      groups[targetIndex].push(...groups[duplicateIndex]);
      groups.splice(duplicateIndex, 1);
      for (const [key, index] of keyToGroupIndex.entries()) {
        if (index === duplicateIndex) {
          keyToGroupIndex.set(key, targetIndex);
        } else if (index > duplicateIndex) {
          keyToGroupIndex.set(key, index - 1);
        }
      }
    }

    for (const key of keys) {
      keyToGroupIndex.set(key, targetIndex);
    }
  }

  const canonicalPapers = groups.map(mergePaperGroup).sort((a, b) => b.date.localeCompare(a.date));

  return {
    papers: canonicalPapers,
    sourceRecords: papers.length,
    canonicalRecords: canonicalPapers.length,
    mergedRecords: papers.length - canonicalPapers.length,
    mergedGroups: groups
      .filter((group) => group.length > 1)
      .map((group) => ({
        title: choosePrimaryPaper(group).title,
        sources: group.map((paper) => paper.versions[0]?.source).filter(Boolean),
        ids: group.map((paper) => paper.id),
      })),
  };
}
