import { assignFirstSeen } from "./lib/first-seen.mjs";
import { extractIdeasJel, ideasUrlsForPaper } from './lib/repec-jel.mjs';
import { writeArtifacts } from "./lib/artifacts.mjs";
import { assignStableIds } from "./lib/stable-ids.mjs";
import { linkArchivedVersions } from "./lib/link-versions.mjs";
import { updateArchive } from "./lib/archive.mjs";
import { carryForwardPapers, degradedSourceEntries } from "./lib/carry-forward.mjs";
import { fetchedStatus, journalStatus } from "./lib/source-status.mjs";
import { recountPublished } from "./lib/published-metrics.mjs";
import { createIngestMetrics, reportIngestMetrics } from "./lib/ingest-metrics.mjs";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { readFile, writeFile } from "node:fs/promises";
import {
  canonicalizePapers,
  compileTaggingRules,
  extractAllMeta,
  extractMeta,
  extractRssItems,
  extractXml,
  firstAuthorKey,
  firstMatch,
  inferTopics,
  normalizeComparableText,
  normalizeDoi,
  parseDate,
  parseCrossrefDate,
  parseRssDate,
  parseWorldBankDate,
  sanitizeExternalUrl,
  stripHtml,
  tagWithRules,
  titleKey,
  unique,
} from "./lib/ingest-core.mjs";

const NBER_PER_PAGE = Number(process.env.NBER_PER_PAGE ?? 20);
const NBER_URL = `https://www.nber.org/api/v1/working_page_listing/contentType/working_paper/_/_/search?page=1&perPage=${NBER_PER_PAGE}&sortBy=public_date&sortOrder=desc`;
const WPS_ROWS = Number(process.env.WPS_ROWS ?? 20);
const WPS_URL = `https://search.worldbank.org/api/v3/wds?format=json&fl=*&rows=${WPS_ROWS}&os=0&sort=docdt%20desc&docty_exact=Policy%20Research%20Working%20Paper`;
const TOP_JOURNAL_ROWS = Number(process.env.TOP_JOURNAL_ROWS ?? 40);
const TOP_JOURNAL_FROM_DATE = process.env.TOP_JOURNAL_FROM_DATE ?? "2025-01-01";
const OPENALEX_MAILTO = process.env.OPENALEX_MAILTO ?? "";
const OPENALEX_MAILTO_PARAM = OPENALEX_MAILTO ? `mailto=${encodeURIComponent(OPENALEX_MAILTO)}` : "";
const ELSEVIER_API_KEY = process.env.ELSEVIER_API_KEY ?? "";
const TODAY = new Date().toISOString().slice(0, 10);
const DAY_MS = 24 * 60 * 60 * 1000;
const SETTLED_CUTOFF = Date.parse(TODAY) - Number(process.env.SETTLED_DAYS ?? 30) * DAY_MS;
const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS ?? 20000);
const ingestMetrics = createIngestMetrics();
const missingAbstractPatterns = [
  /^Crossref metadata did not include an abstract/i,
  /^No abstract available/i,
  /Previous article[\s\S]*Next article|^Free(?:Recent|Front)|^PDF|PDF\s*PDF PLUS/i,
];
const repecSerialCodes = {
  JPubE: "pubeco",
  EER: "ecoedu",
  JDE: "deveco",
};
const repecDoiSerialCodes = {
  JOLE: "jlabec",
  JPE: "jpolec",
};
const elsevierSources = new Set(["JPubE", "EER", "JDE"]);
const topJournalSources = [
  {
    source: "AER",
    title: "American Economic Review",
    issn: "0002-8282",
    group: "Top five",
  },
  {
    source: "QJE",
    title: "The Quarterly Journal of Economics",
    issn: "0033-5533",
    group: "Top five",
  },
  {
    source: "JPE",
    title: "Journal of Political Economy",
    issn: "0022-3808",
    group: "Top five",
  },
  {
    source: "Econometrica",
    title: "Econometrica",
    issn: "0012-9682",
    group: "Top five",
  },
  {
    source: "ReStud",
    title: "The Review of Economic Studies",
    issn: "0034-6527",
    group: "Top five",
  },
  {
    source: "AEJ Applied",
    title: "American Economic Journal Applied Economics",
    issn: "1945-7782",
    group: "AEA field",
  },
  {
    source: "AEJ Policy",
    title: "American Economic Journal Economic Policy",
    issn: "1945-7731",
    group: "AEA field",
  },
  {
    source: "AEJ Macro",
    title: "American Economic Journal Macroeconomics",
    issn: "1945-7707",
    group: "AEA field",
  },
  {
    source: "AEJ Micro",
    title: "American Economic Journal Microeconomics",
    issn: "1945-7669",
    group: "AEA field",
  },
  {
    source: "AER Insights",
    title: "American Economic Review Insights",
    issn: "2640-205X",
    group: "AEA field",
  },
  {
    source: "JPubE",
    title: "Journal of Public Economics",
    issn: "0047-2727",
    group: "Field journal",
  },
  {
    source: "JOLE",
    title: "Journal of Labor Economics",
    issn: "0734-306X",
    group: "Field journal",
  },
  {
    source: "EER",
    title: "Economics of Education Review",
    issn: "0272-7757",
    group: "Field journal",
  },
  {
    source: "JDE",
    title: "Journal of Development Economics",
    issn: "0304-3878",
    group: "Field journal",
  },
  {
    source: "EJ",
    title: "The Economic Journal",
    issn: "0013-0133",
    group: "Field journal",
  },
  {
    source: "ReStat",
    title: "The Review of Economics and Statistics",
    issn: "0034-6535",
    group: "Field journal",
  },
];
const crossrefJelUrls = new Map();
const CEPR_RSS_URL = "https://cepr.org/rss/discussion-paper";
const CEPR_SEARCH_URL =
  "https://cepr.org/publications/discussion-papers/search-discussion-papers?page=0";

const ceprFixtures = [
  {
    id: "cepr-dp21541",
    title:
      "The Labor Market Effects of Regulating Platform Work: Evidence from Chile",
    authors: ["Omar Bamieh", "Juan J. Dolado", "Alvaro Janez", "Felix Wellschmied"],
    year: 2026,
    date: "2026-05-25",
    abstract:
      "The paper studies labor-market effects of regulating platform work in Chile. The CEPR listing classifies it under Labour Economics with J21 and J60 codes.",
    tldr:
      "Studies how platform-work regulation changes labor market outcomes in Chile.",
    fields: ["Labor"],
    methods: ["DiD", "Event Study"],
    datasets: ["Administrative data"],
    outcomes: ["Employment", "Platform work", "Regulation"],
    geography: ["Chile"],
    topics: [],
    jelCodes: [],
    reasonChips: ["CEPR", "Labor", "Regulation", "Chile"],
    versions: [
      {
        source: "CEPR",
        label: "Discussion Paper DP21541",
        date: "2026-05-25",
        url: "https://cepr.org/publications/dp21541",
        sourceId: "DP21541",
      },
    ],
    sourceNote:
      "CEPR direct fetch currently hits Cloudflare in the local scraper; this record is fixture-backed until we choose a compliant ingestion path.",
  },
  {
    id: "cepr-dp21343",
    title: "Why Do Americans No Longer Work So Much More Than Non-Americans?",
    authors: ["Serdar Birinci", "Loukas Karabarbounis", "Kurt See"],
    year: 2026,
    date: "2026-03-30",
    abstract:
      "The paper studies cross-country changes in hours worked and labor supply. The CEPR listing classifies it under Labour Economics, Macroeconomics and Growth, and Public Economics.",
    tldr:
      "Investigates why the historical gap in working hours between Americans and non-Americans has narrowed.",
    fields: ["Labor", "Public Finance"],
    methods: ["Descriptive", "Structural"],
    datasets: ["Survey"],
    outcomes: ["Hours worked", "Labor supply", "Public spending"],
    geography: ["United States", "Cross-country"],
    topics: [],
    jelCodes: [],
    reasonChips: ["CEPR", "Labor", "Public economics", "Cross-country"],
    versions: [
      {
        source: "CEPR",
        label: "Discussion Paper DP21343",
        date: "2026-03-30",
        url: "https://cepr.org/publications/dp21343",
        sourceId: "DP21343",
      },
    ],
    sourceNote:
      "CEPR direct fetch currently hits Cloudflare in the local scraper; this record is fixture-backed until we choose a compliant ingestion path.",
  },
  {
    id: "cepr-dp21342",
    title: "Low Fertility Around the World: The Role of Social Norms",
    authors: ["Kanato Nakakuni", "Michèle Tertilt", "Minchul Yum"],
    year: 2026,
    date: "2026-03-30",
    abstract:
      "The paper studies fertility decline and the role of social norms. The CEPR listing classifies it under Development Economics, Labour Economics, Macroeconomics and Growth, and Public Economics.",
    tldr:
      "Links global fertility patterns to social norms and labor/public-economics mechanisms.",
    fields: ["Labor", "Public Finance"],
    methods: ["Structural", "Descriptive"],
    datasets: ["Survey"],
    outcomes: ["Fertility", "Social norms", "Labor supply"],
    geography: ["Cross-country"],
    topics: [],
    jelCodes: [],
    reasonChips: ["CEPR", "Labor", "Public economics", "Demography"],
    versions: [
      {
        source: "CEPR",
        label: "Discussion Paper DP21342",
        date: "2026-03-30",
        url: "https://cepr.org/publications/dp21342",
        sourceId: "DP21342",
      },
    ],
    sourceNote:
      "CEPR direct fetch currently hits Cloudflare in the local scraper; this record is fixture-backed until we choose a compliant ingestion path.",
  },
  {
    id: "cepr-dp21544",
    title: "Goodbye, Montesquieu: Executive Spillovers in Judicial Elections",
    authors: ["Nicola Fontana", "Tommaso Nannicini", "James Snyder"],
    year: 2026,
    date: "2026-05-26",
    abstract:
      "The paper studies executive spillovers in judicial elections. The CEPR listing classifies it under Political Economy with D72, D73, and K40 codes.",
    tldr:
      "Studies how executive politics spill into judicial elections and institutional accountability.",
    fields: ["Public Finance"],
    methods: ["DiD", "Event Study"],
    datasets: ["Administrative data"],
    outcomes: ["Elections", "Judicial behavior", "Accountability"],
    geography: ["United States"],
    topics: [],
    jelCodes: [],
    reasonChips: ["CEPR", "Political economy", "Institutions"],
    versions: [
      {
        source: "CEPR",
        label: "Discussion Paper DP21544",
        date: "2026-05-26",
        url: "https://cepr.org/publications/dp21544",
        sourceId: "DP21544",
      },
    ],
    sourceNote:
      "CEPR direct fetch currently hits Cloudflare in the local scraper; this record is fixture-backed until we choose a compliant ingestion path.",
  },
];

let cachedRules;

function getRules() {
  cachedRules ??= compileTaggingRules(
    JSON.parse(readFileSync(new URL("../data/tagging-rules.json", import.meta.url), "utf8")),
  );
  return cachedRules;
}

function cleanCrossrefAbstract(value = "") {
  return stripHtml(value).replace(/^Abstract\s+/i, "");
}


function isTitleLikeText(value = "", title = "") {
  const normalizedValue = normalizeComparableText(value);
  const normalizedTitle = normalizeComparableText(title);

  return Boolean(normalizedValue && normalizedTitle && normalizedValue === normalizedTitle);
}

export function hasInformativeText(value = "", title = "") {
  const text = stripHtml(value);

  if (text.length < 40 || isTitleLikeText(text, title)) {
    return false;
  }

  return !missingAbstractPatterns.some((pattern) => pattern.test(text));
}

function isSettled(paper) {
  return Date.parse(paper?.firstSeen) < SETTLED_CUTOFF;
}

const openAlexAbstractCache = new Map();
const openAlexTitleAbstractCache = new Map();
const nberTitleAbstractCache = new Map();
const repecPageCache = new Map();
const elsevierAbstractCache = new Map();

function openAlexWorkUrl(doi) {
  const params = OPENALEX_MAILTO_PARAM ? `?${OPENALEX_MAILTO_PARAM}` : "";
  return `https://api.openalex.org/works/doi:${encodeURIComponent(doi)}${params}`;
}

export function abstractFromOpenAlexIndex(index) {
  if (!index || typeof index !== "object") {
    return "";
  }

  const words = [];

  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) {
      continue;
    }

    for (const position of positions) {
      words[position] = word;
    }
  }

  return words.filter(Boolean).join(" ").trim();
}

function openAlexTitleSearchUrl(title) {
  const params = new URLSearchParams({
    search: title,
    "per-page": "8",
  });

  if (OPENALEX_MAILTO) {
    params.set("mailto", OPENALEX_MAILTO);
  }

  return `https://api.openalex.org/works?${params.toString()}`;
}

function crossrefTitleSearchUrl(title) {
  const params = new URLSearchParams({
    "query.title": title,
    rows: "8",
  });
  return `https://api.crossref.org/works?${params.toString()}`;
}

function normalizedTitleWithAllowedPrefix(value = "") {
  return normalizeComparableText(value).replace(
    /^(data and code for|replication data for|replication package for)\s+/,
    "",
  );
}

export function authorKey(value = "") {
  const [lastNameFirst] = value.split(",");
  const name = value.includes(",") ? lastNameFirst : value;

  return normalizeComparableText(name)
    .split(" ")
    .filter((part) => part.length > 1)
    .at(-1) ?? "";
}

function openAlexAuthorNames(work) {
  return (work.authorships ?? [])
    .map((authorship) => authorship.author?.display_name)
    .filter(Boolean);
}

function crossrefAuthorNames(item) {
  return (item.author ?? [])
    .map((author) => `${author.given ?? ""} ${author.family ?? ""}`.trim())
    .filter(Boolean);
}

export function hasAuthorOverlap(localAuthors, candidateAuthors) {
  const localKeys = new Set(localAuthors.map(authorKey).filter(Boolean));

  if (localKeys.size === 0 || candidateAuthors.length === 0) {
    return true;
  }

  return candidateAuthors.some((author) => localKeys.has(authorKey(author)));
}

export function isOpenAlexTitleMatch(work, title) {
  const target = normalizeComparableText(title);
  const candidate = normalizeComparableText(work.title ?? "");
  const candidateWithoutPrefix = normalizedTitleWithAllowedPrefix(work.title ?? "");

  return candidate === target || candidateWithoutPrefix === target;
}

function isAcceptableOpenAlexFallbackType(work, title) {
  if (["report", "preprint", "article"].includes(work.type)) {
    return true;
  }

  if (work.type !== "dataset") {
    return false;
  }

  const candidate = normalizeComparableText(work.title ?? "");
  const target = normalizeComparableText(title);
  return candidate.startsWith(`data and code for ${target}`) || candidate.startsWith(`replication data for ${target}`);
}

async function fetchOpenAlexAbstract(doi) {
  const normalizedDoi = normalizeDoi(doi);

  if (!normalizedDoi) {
    return "";
  }

  if (openAlexAbstractCache.has(normalizedDoi)) {
    return openAlexAbstractCache.get(normalizedDoi);
  }

  try {
    const work = await fetchJson(openAlexWorkUrl(normalizedDoi));
    const abstract = abstractFromOpenAlexIndex(work.abstract_inverted_index);
    openAlexAbstractCache.set(normalizedDoi, abstract);
    return abstract;
  } catch {
    openAlexAbstractCache.set(normalizedDoi, "");
    return "";
  }
}

async function prefetchOpenAlexAbstracts(dois) {
  // DOIs containing OpenAlex filter syntax use the existing single-work lookup.
  const pending = unique(dois.map(normalizeDoi)).filter(doi =>
    /^10\.\d+\/[a-z0-9./_()-]+$/.test(doi) && !openAlexAbstractCache.has(doi));

  for (let start = 0; start < pending.length; start += 50) {
    const batch = new Set(pending.slice(start, start + 50));
    const params = new URLSearchParams({
      filter: `doi:${[...batch].join("|")}`,
      select: "doi,abstract_inverted_index",
      "per-page": "50",
    });
    const mailto = OPENALEX_MAILTO_PARAM ? `&${OPENALEX_MAILTO_PARAM}` : "";

    try {
      const { results } = await fetchJson(`https://api.openalex.org/works?${params}${mailto}`);
      for (const work of results) {
        const doi = normalizeDoi(work.doi);
        if (batch.has(doi) && !openAlexAbstractCache.has(doi)) {
          openAlexAbstractCache.set(doi, abstractFromOpenAlexIndex(work.abstract_inverted_index));
        }
      }
    } catch {
      // Leave uncached DOIs for the usual per-work lookup.
    }
  }
}

async function fetchOpenAlexTitleAbstract({ title, doi, authors }) {
  const titleKey = normalizeComparableText(title);

  if (!titleKey) {
    return "";
  }

  if (openAlexTitleAbstractCache.has(titleKey)) {
    return openAlexTitleAbstractCache.get(titleKey);
  }

  try {
    const data = await fetchJson(openAlexTitleSearchUrl(title));
    const normalizedDoi = normalizeDoi(doi);

    for (const work of data.results ?? []) {
      const workDoi = normalizeDoi(work.doi);

      if (workDoi && normalizedDoi && workDoi === normalizedDoi) {
        continue;
      }

      if (
        !isOpenAlexTitleMatch(work, title) ||
        !isAcceptableOpenAlexFallbackType(work, title) ||
        !hasAuthorOverlap(authors, openAlexAuthorNames(work))
      ) {
        continue;
      }

      const abstract = abstractFromOpenAlexIndex(work.abstract_inverted_index);

      if (hasInformativeText(abstract, title)) {
        openAlexTitleAbstractCache.set(titleKey, abstract);
        return abstract;
      }
    }
  } catch {
    // Leave the abstract empty if OpenAlex title search fails.
  }

  openAlexTitleAbstractCache.set(titleKey, "");
  return "";
}

async function fetchNberTitleAbstract({ title, doi, authors }) {
  const titleCacheKey = normalizeComparableText(title);

  if (!titleCacheKey) {
    return "";
  }

  if (nberTitleAbstractCache.has(titleCacheKey)) {
    return nberTitleAbstractCache.get(titleCacheKey);
  }

  try {
    const data = await fetchJson(crossrefTitleSearchUrl(title));
    const normalizedDoi = normalizeDoi(doi);

    for (const item of data.message?.items ?? []) {
      const itemTitle = stripHtml(item.title?.[0] ?? "");
      const itemDoi = normalizeDoi(item.DOI);
      const nberPaperId = itemDoi.match(/^10\.3386\/(w\d+)$/i)?.[1]?.toLowerCase();

      if (
        !nberPaperId ||
        (itemDoi && normalizedDoi && itemDoi === normalizedDoi) ||
        normalizeComparableText(itemTitle) !== titleCacheKey ||
        !hasAuthorOverlap(authors, crossrefAuthorNames(item))
      ) {
        continue;
      }

      const html = await fetchText(`https://www.nber.org/papers/${nberPaperId}`);
      const abstract = extractNberAbstract(html, "");

      if (hasInformativeText(abstract, title)) {
        nberTitleAbstractCache.set(titleCacheKey, abstract);
        return abstract;
      }
    }
  } catch {
    // Leave the abstract empty if Crossref or NBER lookup fails.
  }

  nberTitleAbstractCache.set(titleCacheKey, "");
  return "";
}

function elsevierAbstractUrl(kind, doi) {
  const encodedDoi = encodeURIComponent(normalizeDoi(doi));
  return `https://api.elsevier.com/content/${kind}/doi/${encodedDoi}?httpAccept=text/xml&view=META_ABS`;
}

export function extractElsevierAbstract(xml) {
  const candidates = [
    firstMatch(xml, /<dc:description[^>]*>([\s\S]*?)<\/dc:description>/i),
    firstMatch(xml, /<description[^>]*>([\s\S]*?)<\/description>/i),
    firstMatch(xml, /<ce:abstract[^>]*>([\s\S]*?)<\/ce:abstract>/i),
    firstMatch(xml, /<abstracts[^>]*>([\s\S]*?)<\/abstracts>/i),
    firstMatch(xml, /<abstract[^>]*>([\s\S]*?)<\/abstract>/i),
  ];

  return stripHtml(candidates.find((candidate) => stripHtml(candidate).length > 0) ?? "");
}

async function fetchElsevierAbstract({ doi, source, title }) {
  const normalizedDoi = normalizeDoi(doi);

  if (!ELSEVIER_API_KEY || !normalizedDoi || !elsevierSources.has(source)) {
    return "";
  }

  if (elsevierAbstractCache.has(normalizedDoi)) {
    return elsevierAbstractCache.get(normalizedDoi);
  }

  for (const kind of ["abstract", "article"]) {
    try {
      const response = await fetchWithTimeout(elsevierAbstractUrl(kind, normalizedDoi), {
        headers: {
          accept: "text/xml,application/xml;q=0.9,*/*;q=0.5",
          "user-agent": "econ-papers-terminal/0.1 (+local prototype)",
          "X-ELS-APIKey": ELSEVIER_API_KEY,
        },
      });

      if (!response.ok) {
        continue;
      }

      const xml = await response.text();
      const abstract = extractElsevierAbstract(xml);

      if (hasInformativeText(abstract, title)) {
        elsevierAbstractCache.set(normalizedDoi, abstract);
        return abstract;
      }
    } catch {
      // Try the next Elsevier endpoint before giving up.
    }
  }

  elsevierAbstractCache.set(normalizedDoi, "");
  return "";
}

export function repecUrlFromCrossrefItem(source, item) {
  const doi = normalizeDoi(item.DOI);
  const doiSerialCode = repecDoiSerialCodes[source];

  if (doiSerialCode && doi) {
    return `https://ideas.repec.org/a/ucp/${doiSerialCode}/doi${doi.replace("/", "-")}.html`;
  }

  const serialCode = repecSerialCodes[source];
  const textMiningUrl = (item.link ?? []).find((link) =>
    /api\.elsevier\.com\/content\/article\/PII:/i.test(link.URL ?? ""),
  )?.URL;
  const pii = textMiningUrl?.match(/PII:S?([^?]+)/i)?.[1]?.toLowerCase();
  const year = parseCrossrefDate(item).slice(0, 4);
  const volume = item.volume;
  const issue = String(item.issue || "C").toLowerCase();

  if (!serialCode || !pii || !volume || !year) {
    return "";
  }

  return `https://ideas.repec.org/a/eee/${serialCode}/v${volume}y${year}i${issue}s${pii}.html`;
}

export function econPapersMirrorUrl(ideasUrl) {
  const elsevierMatch = ideasUrl.match(
    /^https:\/\/ideas\.repec\.org\/a\/([^/]+)\/([^/]+)\/v([^y]+)y([^i]+)i([^s]+)s([^.]+)\.html$/i,
  );

  if (elsevierMatch) {
    const [, provider, series, volume, year, issue, item] = elsevierMatch;
    return `https://econpapers.repec.org/article/${provider}${series}/v_3a${volume}_3ay_3a${year}_3ai_3a${issue}_3as${item}.htm`;
  }

  const doiMatch = ideasUrl.match(/^https:\/\/ideas\.repec\.org\/a\/([^/]+)\/([^/]+)\/(doi.+)\.html$/i);

  if (doiMatch) {
    const [, provider, series, item] = doiMatch;
    return `https://econpapers.repec.org/article/${provider}${series}/${item}.htm`;
  }

  return "";
}

export function extractIdeasAbstract(html) {
  const abstractBody = firstMatch(html, /<div\s+id=["']abstract-body["']>\s*([\s\S]*?)\s*<\/div>/i);

  if (abstractBody) {
    return stripHtml(abstractBody);
  }

  const description = extractMeta(html, "description").replace(/^Downloadable\s+\(with restrictions\)!\s*/i, "");
  return stripHtml(description);
}

export function extractEconPapersAbstract(html) {
  const citationAbstract = firstMatch(
    html,
    /<meta\s+name=["']citation_abstract["']\s+content=["']([^"']*)["']\s*\/?>/i,
  );

  if (citationAbstract) {
    return stripHtml(citationAbstract);
  }

  return stripHtml(firstMatch(html, /Abstract:\s*([\s\S]*?)(?:<p>|<br|<meta|<\/td>)/i));
}

export async function fetchRepecPageAbstract(url, extractor, onStatus = () => {}) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, {
        headers: {
          accept: "text/html,*/*;q=0.5",
          "user-agent": "Mozilla/5.0 econ-papers-terminal/0.1 (+local prototype)",
        },
      }, attempt > 0);

      onStatus(response.status);
      if (response.status === 404) {
        return "";
      }

      if (!response.ok) {
        if (response.status >= 500 || response.status === 429) {
          await sleep(500 * (attempt + 1));
          continue;
        }

        return "";
      }

      const html = await response.text();
      const value = extractor(html);
      return value && (!Array.isArray(value) || value.length) ? value : "";
    } catch (error) {
      if (error.jelStop) throw error;
      // Retry transient source failures, then fall through to the next mirror.
    }

    await sleep(350 * (attempt + 1));
  }

  return "";
}

async function fetchRepecMetadata(url, onStatus) {
  if (repecPageCache.has(url)) return repecPageCache.get(url);

  const extractAbstract = new URL(url).hostname === "econpapers.repec.org"
    ? extractEconPapersAbstract : extractIdeasAbstract;
  const page = await fetchRepecPageAbstract(url, (html) => ({
    abstract: extractAbstract(html),
    jelCodes: extractIdeasJel(html),
  }), onStatus);
  if (page) repecPageCache.set(url, page);
  return page;
}

async function fetchRepecAbstract({ source, item, title }) {
  const url = repecUrlFromCrossrefItem(source, item);

  if (!url) {
    return "";
  }

  const page = await fetchRepecMetadata(url);
  if (hasInformativeText(page?.abstract, title)) return page.abstract;

  const mirrorUrl = econPapersMirrorUrl(url);
  const mirror = mirrorUrl ? await fetchRepecMetadata(mirrorUrl) : "";
  return hasInformativeText(mirror?.abstract, title) ? mirror.abstract : "";
}

async function resolveJournalAbstract({ doi, item, source, title, authors }) {
  const elsevierAbstract = await fetchElsevierAbstract({ doi, source, title });

  if (hasInformativeText(elsevierAbstract, title)) {
    return elsevierAbstract;
  }

  const openAlexAbstract = await fetchOpenAlexAbstract(doi);

  if (hasInformativeText(openAlexAbstract, title)) {
    return openAlexAbstract;
  }

  const repecAbstract = await fetchRepecAbstract({ source, item, title });

  if (hasInformativeText(repecAbstract, title)) {
    return repecAbstract;
  }

  const openAlexTitleAbstract = await fetchOpenAlexTitleAbstract({ title, doi, authors });

  if (hasInformativeText(openAlexTitleAbstract, title)) {
    return openAlexTitleAbstract;
  }

  return fetchNberTitleAbstract({ title, doi, authors });
}

async function fetchJson(url) {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    let response;

    try {
      response = await fetchWithTimeout(url, {
        headers: {
          accept: "application/json,text/html;q=0.8,*/*;q=0.5",
          "user-agent": "econ-papers-terminal/0.1 (+local prototype)",
        },
      }, attempt > 0);
    } catch (error) {
      if (attempt < 4) {
        await sleep(1200 * (attempt + 1));
        continue;
      }

      throw error;
    }

    if (response.ok) {
      return response.json();
    }

    if (response.status === 429 || response.status >= 500) {
      const retryAfter = Number(response.headers.get("retry-after"));
      if (response.status === 429 && Number.isFinite(retryAfter) && retryAfter > 60) {
        throw new Error(`${response.status} ${response.statusText}`);
      }
      const delay = Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 5000)
        : 1200 * (attempt + 1);
      await sleep(delay);
      continue;
    }

    throw new Error(`${response.status} ${response.statusText}`);
  }

  throw new Error(`Failed to fetch JSON after retries: ${url}`);
}

async function fetchText(url) {
  const response = await fetchWithTimeout(url, {
    headers: {
      accept: "text/html,*/*;q=0.5",
      "user-agent": "Mozilla/5.0 econ-papers-terminal/0.1 (+local prototype)",
    },
  });

  if (!response.ok) {
    throw new Error(`${response.status} ${response.statusText}`);
  }

  return response.text();
}

export function extractNberAbstract(html, fallback) {
  const intro = firstMatch(
    html,
    /<div class="page-header__intro-inner">\s*<p>\s*([\s\S]*?)\s*<\/p>/i,
  );
  return stripHtml(intro || fallback);
}

export function buildTldr(abstract, title = "") {
  if (!hasInformativeText(abstract, title)) {
    return "";
  }

  const firstSentence = abstract.match(/^(.+?[.!?])\s/)?.[1] ?? abstract;
  const compact = firstSentence.length > 220 ? `${firstSentence.slice(0, 217).trim()}...` : firstSentence;
  return compact;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}, retry = false) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await ingestMetrics.request(url, {
      retry,
      fetchResponse: () => fetch(url, { ...options, signal: controller.signal }),
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error(`Timed out after ${FETCH_TIMEOUT_MS}ms: ${url}`);
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function buildReasonChips({ source, fields, methods, datasets, newThisWeek, hasPdf }) {
  return unique([
    source,
    ...fields.slice(0, 2),
    ...methods.filter((method) => method !== "Descriptive").slice(0, 2),
    ...datasets.slice(0, 1),
    newThisWeek ? "New" : "",
    hasPdf ? "PDF link" : "",
  ]);
}

// Source subjects are not retained on papers; preserve their mapper tags by union.
export function retagPapers(papers, rules) {
  return papers.map((paper) => {
    const text = `${paper.title} ${paper.abstract}`;
    const tags = {};
    for (const key of ["fields", "methods", "datasets", "outcomes", "geography"]) {
      tags[key] = unique([...paper[key], ...tagWithRules(text, rules[key])]);
    }
    if (tags.methods.length === 0) {
      tags.methods = ["Descriptive"];
    }
    tags.topics = unique([...(paper.topics ?? []), ...inferTopics(text)]);
    // Canonical/fixture chips include information beyond buildReasonChips inputs.
    // Keep them, including New/PDF flags, and add freshly derived tag chips.
    return {
      ...paper,
      ...tags,
      reasonChips: unique([
        ...paper.reasonChips,
        ...buildReasonChips({
          source: paper.versions[0]?.source,
          ...tags,
          newThisWeek: paper.reasonChips.includes("New"),
          hasPdf: paper.reasonChips.includes("PDF link"),
        }),
      ]),
    };
  }).filter((paper) => paper.fields.length > 0);
}

export function parseWorldBankAuthors(authors) {
  if (!authors || typeof authors !== "object") {
    return [];
  }

  return Object.values(authors)
    .map((entry) => entry?.author)
    .filter(Boolean)
    .map(stripHtml);
}

export function parseWorldBankAbstract(abstracts) {
  if (!abstracts || typeof abstracts !== "object") {
    return "";
  }

  return stripHtml(abstracts["cdata!"] ?? "");
}

export function parseCeprAuthors(value) {
  return value
    .split(/\s*,\s*/)
    .map(stripHtml)
    .filter(Boolean);
}

export function parseCeprTitle(value, sourceId) {
  return stripHtml(value).replace(new RegExp(`^${sourceId}\\s+`, "i"), "");
}

export function crossrefAuthors(authors = []) {
  return authors
    .map((author) => [author.given, author.family].filter(Boolean).join(" "))
    .map((name) =>
      name.replace(
        /([a-z])([ÁÉÍÓÚ])/g,
        (_, prefix, character) => `${prefix}${character.toLowerCase()}`,
      ),
    )
    .filter(Boolean);
}

export function crossrefLabel(item, journalTitle) {
  const volume = item.volume ? ` ${item.volume}` : "";
  const issue = item.issue ? `(${item.issue})` : "";
  const pages = item.page ? `:${item.page}` : "";
  return `${journalTitle}${volume}${issue}${pages}`;
}

export function isResearchArticleCandidate(title) {
  return !/^(?:index|(?:recent )?referees)(?:\s+to\s+volume\s+\d+)?[\s.,:;!–—-]*$/i.test(title.trim()) && !/^(front matter|back matter|erratum|errata|correction|corrigendum|annual reports?|report of the|volume contents|editorial board|introduction by the editor|editor's note|retraction)\b/i.test(title.trim());
}

export function mapNberRecord({ item, listingUrl, sourceId, detailHtml, detailError, previousDetails, rules }) {
  const title = previousDetails?.title ?? stripHtml(extractMeta(detailHtml, "citation_title") || item.title);
  const detailAuthors = previousDetails?.authors ?? extractAllMeta(detailHtml, "citation_author");
  const authors = detailAuthors.length ? detailAuthors : item.authors.map(stripHtml);
  const date = previousDetails?.date ?? parseDate(extractMeta(detailHtml, "citation_publication_date"), item.displaydate);
  const doi = previousDetails?.doi ?? extractMeta(detailHtml, "citation_doi");
  const pdfUrl = previousDetails?.pdfUrl ?? sanitizeExternalUrl(extractMeta(detailHtml, "citation_pdf_url"));
  const abstract = previousDetails?.abstract ?? extractNberAbstract(detailHtml, item.abstract);
  const text = `${title} ${abstract}`;
  const fields = tagWithRules(text, rules.fields);
  const methods = unique(tagWithRules(text, rules.methods));
  const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
  const datasets = unique(tagWithRules(text, rules.datasets));
  const outcomes = unique(tagWithRules(text, rules.outcomes));
  const geography = unique(tagWithRules(text, rules.geography));
  const topics = unique(inferTopics(text));

  const rawRecord = {
    source: "NBER",
    title,
    authors,
    date,
    displayDate: item.displaydate,
    abstract,
    url: sanitizeExternalUrl(listingUrl),
    sourceId,
    doi,
    pdfUrl,
    newThisWeek: Boolean(item.newthisweek),
    detailStatus: detailError ? "error" : "ok",
    detailError,
  };

  if (!title || !isResearchArticleCandidate(title)) {
    return { rawRecord, paper: null };
  }

  const paper = {
    id: `nber-${sourceId}`,
    title,
    authors,
    year: Number(date.slice(0, 4)),
    date,
    abstract,
    tldr: buildTldr(abstract),
    fields,
    methods: finalMethods,
    datasets,
    outcomes,
    geography,
    topics,
    topics: [],
    jelCodes: [],
    reasonChips: buildReasonChips({
      source: "NBER",
      fields,
      methods: finalMethods,
      datasets,
      newThisWeek: Boolean(item.newthisweek),
      hasPdf: Boolean(pdfUrl),
    }),
    identifiers: {
      doi: normalizeDoi(doi) || undefined,
      titleKey: titleKey(title),
      firstAuthorKey: firstAuthorKey(authors),
      sourceIds: [sourceId],
    },
    versions: [
      {
        source: "NBER",
        label: `Working Paper ${sourceId}`,
        date,
        url: sanitizeExternalUrl(listingUrl),
        pdfUrl: pdfUrl || undefined,
        sourceId,
      },
    ],
    sourceNote: `Generated from NBER listing and detail-page metadata. Field, method, dataset, outcome, geography, and topic chips are deterministic dictionary tags, not source-provided classifications.${doi ? ` DOI: ${doi}.` : ""}`,
  };

  return { rawRecord, paper };
}

function settledNberDetails(previousCatalog, previousRecords) {
  const rawBySourceId = new Map(previousRecords.map(record => [record.sourceId, record]));
  const detailsBySourceId = new Map();

  for (const paper of previousCatalog?.papers ?? []) {
    if (!isSettled(paper)) continue;
    for (const version of paper.versions.filter(version => version.source === "NBER")) {
      const raw = rawBySourceId.get(version.sourceId);
      if (raw?.detailStatus === "ok" && hasInformativeText(raw.abstract, raw.title)) {
        detailsBySourceId.set(version.sourceId, raw);
      } else if (paper.versions.length === 1 && hasInformativeText(paper.abstract, paper.title)) {
        detailsBySourceId.set(version.sourceId, {
          title: paper.title,
          authors: paper.authors,
          date: version.date,
          doi: paper.identifiers?.doi ?? "",
          pdfUrl: version.pdfUrl ?? "",
          abstract: paper.abstract,
        });
      }
    }
  }

  return detailsBySourceId;
}

async function mapWithConcurrency(items, concurrency, map) {
  const results = new Array(items.length);
  let nextIndex = 0;

  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (nextIndex < items.length) {
      const index = nextIndex++;
      results[index] = await map(items[index]);
    }
  }));

  return results;
}

export async function ingestNber(previousCatalog, previousRecords = []) {
  const data = await fetchJson(NBER_URL);
  const settled = settledNberDetails(previousCatalog, previousRecords);

  const records = await mapWithConcurrency(data.results, 4, async (item) => {
    const listingUrl = new URL(item.url, "https://www.nber.org").toString();
    const sourceId = item.url.split("/").pop();
    const previousDetails = settled.get(sourceId);
    let detailHtml = "";
    let detailError = null;

    if (!previousDetails) {
      try {
        detailHtml = await fetchText(listingUrl);
      } catch (error) {
        detailError = error.message;
      }
    }

    return mapNberRecord({ item, listingUrl, sourceId, detailHtml, detailError, previousDetails, rules: getRules() });
  });

  return {
    papers: records.map(({ paper }) => paper).filter(Boolean),
    rawRecords: records.map(({ rawRecord }) => rawRecord),
    totalResults: data.totalResults,
  };
}

export function mapWpsDocument({ item, rules }) {
  const title = stripHtml(item.display_title ?? item.docna?.["0"]?.docna ?? "");
  const authors = parseWorldBankAuthors(item.authors);
  const abstract = parseWorldBankAbstract(item.abstracts);
  const date = parseWorldBankDate(item.docdt);
  const sourceId = item.repnb ?? `D${item.id}`;
  const text = `${title} ${abstract} ${item.topicv3_name ?? ""} ${item.topic ?? ""}`;
  const fields = tagWithRules(text, rules.fields);
  const methods = unique(tagWithRules(text, rules.methods));
  const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
  const datasets = unique(tagWithRules(text, rules.datasets));
  const outcomes = unique(tagWithRules(text, rules.outcomes));
  const geography = unique([
    ...tagWithRules(text, rules.geography),
    ...(typeof item.count === "string" ? item.count.split(",").map(stripHtml) : []),
    ...(typeof item.admreg === "string" ? item.admreg.split(";").map(stripHtml) : []),
  ]).slice(0, 5);
  const topics = unique(inferTopics(text));

  const rawRecord = {
    source: "WPS",
    title,
    authors,
    date,
    abstract,
    url: sanitizeExternalUrl(item.url),
    pdfUrl: sanitizeExternalUrl(item.pdfurl),
    sourceId,
    doi: item.dois,
    topics: item.topicv3_name,
    documentType: item.docty,
  };

  if (!title || !isResearchArticleCandidate(title)) {
    return { rawRecord, paper: null };
  }

  const paper = {
    id: `wps-${String(sourceId).toLowerCase()}`,
    title,
    authors,
    year: Number(date.slice(0, 4)),
    date,
    abstract,
    tldr: buildTldr(abstract),
    fields,
    methods: finalMethods,
    datasets,
    outcomes,
    geography,
    topics,
    topics: [],
    jelCodes: [],
    reasonChips: buildReasonChips({
      source: "WPS",
      fields,
      methods: finalMethods,
      datasets,
      newThisWeek: false,
      hasPdf: Boolean(item.pdfurl),
    }),
    identifiers: {
      doi: normalizeDoi(item.dois) || undefined,
      titleKey: titleKey(title),
      firstAuthorKey: firstAuthorKey(authors),
      sourceIds: [sourceId],
    },
    versions: [
      {
        source: "WPS",
        label: `Policy Research Working Paper ${sourceId}`,
        date,
        url: sanitizeExternalUrl(item.url),
        pdfUrl: sanitizeExternalUrl(item.pdfurl) || undefined,
        sourceId,
      },
    ],
    sourceNote: `Generated from the World Bank Documents & Reports API. Field, method, dataset, outcome, geography, and topic chips are deterministic dictionary tags, not source-provided classifications.${item.dois ? ` DOI: ${item.dois}.` : ""}`,
  };

  return { rawRecord, paper };
}

// The World Bank publishes translations of a working paper as separate documents
// that share its report number (e.g. WPS11486 in English, Spanish, French and
// Portuguese). They are the same paper, so keep one record per report number:
// prefer English, then a record with a DOI, then the earliest document.
export function dedupeWpsDocuments(documents) {
  const rank = (item) => [
    String(item.lang ?? "").toLowerCase() === "english" ? 0 : 1,
    item.dois ? 0 : 1,
    String(item.docdt ?? ""),
    String(item.id ?? ""),
  ];
  const compare = (a, b) => {
    const [ra, rb] = [rank(a), rank(b)];
    for (let i = 0; i < ra.length; i++) {
      if (ra[i] < rb[i]) return -1;
      if (ra[i] > rb[i]) return 1;
    }
    return 0;
  };
  const byReport = new Map();
  for (const item of documents) {
    const key = String(item.repnb ?? `D${item.id}`).toUpperCase();
    const current = byReport.get(key);
    if (!current || compare(item, current) < 0) byReport.set(key, item);
  }
  const kept = new Set(byReport.values());
  return documents.filter((item) => kept.has(item));
}

async function ingestWps() {
  const data = await fetchJson(WPS_URL);
  const documents = dedupeWpsDocuments(Object.values(data.documents ?? {}).filter((document) => document.id));
  const papers = [];
  const rawRecords = [];

  for (const item of documents) {
    const { rawRecord, paper } = mapWpsDocument({ item, rules: getRules() });
    rawRecords.push(rawRecord);
    if (paper) {
      papers.push(paper);
    }
  }

  return { papers, rawRecords, totalResults: data.total };
}

export function mapCeprItem({ item, rules }) {
  const sourceId = extractXml(item, "cepr:dp_number");
  const title = parseCeprTitle(extractXml(item, "title"), sourceId);
  const abstract = extractXml(item, "description");
  const authors = parseCeprAuthors(extractXml(item, "dc:creator"));
  const date = parseRssDate(extractXml(item, "pubDate"));
  const url = sanitizeExternalUrl(extractXml(item, "link"));
  const programmeAreas = extractXml(item, "cepr:programme_areas");
  const text = `${title} ${abstract} ${programmeAreas}`;
  const fields = tagWithRules(text, rules.fields);
  const methods = unique(tagWithRules(text, rules.methods));
  const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
  const datasets = unique(tagWithRules(text, rules.datasets));
  const outcomes = unique(tagWithRules(text, rules.outcomes));
  const geography = unique(tagWithRules(text, rules.geography));
  const topics = unique(inferTopics(text));

  const rawRecord = {
    source: "CEPR",
    title,
    authors,
    date,
    abstract,
    url,
    sourceId,
    programmeAreas,
  };

  if (!title || !isResearchArticleCandidate(title)) {
    return { rawRecord, paper: null };
  }

  const paper = {
    id: `cepr-${String(sourceId).toLowerCase()}`,
    title,
    authors,
    year: Number(date.slice(0, 4)),
    date,
    abstract,
    tldr: buildTldr(abstract),
    fields,
    methods: finalMethods,
    datasets,
    outcomes,
    geography,
    topics,
    topics: [],
    jelCodes: [],
    reasonChips: buildReasonChips({
      source: "CEPR",
      fields,
      methods: finalMethods,
      datasets,
      newThisWeek: false,
      hasPdf: false,
    }),
    identifiers: {
      titleKey: titleKey(title),
      firstAuthorKey: firstAuthorKey(authors),
      sourceIds: [sourceId],
    },
    versions: [
      {
        source: "CEPR",
        label: `Discussion Paper ${sourceId}`,
        date,
        url,
        sourceId,
      },
    ],
    sourceNote: `Generated from CEPR's official Discussion Papers RSS feed. Field, method, dataset, outcome, geography, and topic chips are deterministic dictionary tags, not source-provided classifications.${programmeAreas ? ` CEPR programme areas: ${programmeAreas}.` : ""}`,
  };

  return { rawRecord, paper };
}

async function ingestCepr() {
  const xml = await fetchText(CEPR_RSS_URL);
  const items = extractRssItems(xml);
  const papers = [];
  const rawRecords = [];

  for (const item of items) {
    const { rawRecord, paper } = mapCeprItem({ item, rules: getRules() });
    rawRecords.push(rawRecord);
    if (paper) {
      papers.push(paper);
    }
  }

  return { papers, rawRecords, totalResults: items.length };
}

function journalPaperId(source, doi, title) {
  return `${source.toLowerCase()}-${String(doi ?? title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")}`;
}

export function mapTopJournalItem({ item, source, journalTitle, abstract, rules, date = parseCrossrefDate(item) }) {
  const jelUrl = repecUrlFromCrossrefItem(source, item);
  if (jelUrl) crossrefJelUrls.set(normalizeDoi(item.DOI), jelUrl);
  const title = stripHtml(item.title?.[0] ?? "");
  const authors = crossrefAuthors(item.author);
  const doi = item.DOI;
  const text = `${title} ${abstract} ${(item.subject ?? []).join(" ")}`;
  const fields = tagWithRules(text, rules.fields);
  const methods = unique(tagWithRules(text, rules.methods));
  const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
  const datasets = unique(tagWithRules(text, rules.datasets));
  const outcomes = unique(tagWithRules(text, rules.outcomes));
  const geography = unique(tagWithRules(text, rules.geography));
  const topics = unique(inferTopics(text));

  const rawRecord = {
    source,
    title,
    authors,
    date,
    abstract,
    url: sanitizeExternalUrl(item.URL),
    doi,
    journalTitle,
    volume: item.volume,
    issue: item.issue,
    page: item.page,
    subjects: item.subject,
  };

  if (!title || !isResearchArticleCandidate(title)) {
    return { rawRecord, paper: null };
  }

  const paper = {
    id: journalPaperId(source, doi, title),
    title,
    authors,
    year: Number(date.slice(0, 4)),
    date,
    abstract,
    tldr: buildTldr(abstract, title),
    fields,
    methods: finalMethods,
    datasets,
    outcomes,
    geography,
    topics,
    topics: [],
    jelCodes: [],
    reasonChips: buildReasonChips({
      source,
      fields,
      methods: finalMethods,
      datasets,
      newThisWeek: false,
      hasPdf: false,
    }),
    identifiers: {
      doi: normalizeDoi(doi) || undefined,
      titleKey: titleKey(title),
      firstAuthorKey: firstAuthorKey(authors),
      sourceIds: [doi],
    },
    versions: [
      {
        source,
        label: crossrefLabel(item, journalTitle),
        date,
        url: sanitizeExternalUrl(item.URL),
        sourceId: doi,
      },
    ],
    sourceNote: `Generated from Crossref metadata for ${journalTitle}. Missing Crossref abstracts are enriched from the optional Elsevier API, OpenAlex DOI/title matches, RePEc/IDEAS, and exact-title NBER working-paper matches when available; otherwise the generated catalog leaves the abstract empty. Field, method, dataset, outcome, geography, and topic chips are deterministic dictionary tags, not journal-provided classifications.${doi ? ` DOI: ${doi}.` : ""}`,
  };

  return { rawRecord, paper };
}

export async function ingestTopJournal({ source, title: journalTitle, issn }, previous = previousCatalogLookup()) {
  const endpoint = `https://api.crossref.org/journals/${issn}/works?filter=type:journal-article,from-pub-date:${TOP_JOURNAL_FROM_DATE},until-pub-date:${TODAY}&sort=published&order=desc&rows=${TOP_JOURNAL_ROWS}`;
  const data = await fetchJson(endpoint);
  const papers = [];
  const rawRecords = [];

  const entries = (data.message.items ?? []).map(item => {
    const title = stripHtml(item.title?.[0] ?? "");
    const candidate = Boolean(title && isResearchArticleCandidate(title));
    if (!candidate) return { item, title, candidate, availableAbstract: "" };

    const crossrefAbstract = cleanCrossrefAbstract(item.abstract ?? "");
    const doi = item.DOI;
    const old = previous.byId.get(journalPaperId(source, doi, title)) ?? previous.byDoi.get(normalizeDoi(doi));
    const previousAbstract = isSettled(old) && hasInformativeText(old.abstract, title) ? old.abstract : "";
    const availableAbstract = hasInformativeText(crossrefAbstract, title) ? crossrefAbstract : previousAbstract;
    return { item, title, candidate, availableAbstract };
  });
  await prefetchOpenAlexAbstracts(entries.filter(entry => entry.candidate && !entry.availableAbstract).map(entry => entry.item.DOI));

  for (const { item, title, candidate, availableAbstract } of entries) {
    const date = parseCrossrefDate(item);
    const abstract = candidate && !availableAbstract
      ? await resolveJournalAbstract({ doi: item.DOI, item, source, title, authors: crossrefAuthors(item.author) })
      : availableAbstract;
    const { rawRecord, paper } = mapTopJournalItem({ item, source, journalTitle, abstract, rules: getRules(), date });
    rawRecords.push(rawRecord);
    if (paper) {
      papers.push(paper);
    }
  }

  return {
    papers,
    rawRecords,
    totalResults: data.message["total-results"],
    endpoint,
  };
}

async function ingestTopJournals(previousCatalog) {
  const papers = [];
  const records = {};
  const journals = {};
  const previous = previousCatalogLookup(previousCatalog);

  for (const journal of topJournalSources) {
    try {
      const result = await ingestTopJournal(journal, previous);
      papers.push(...result.papers);
      records[journal.source] = result.rawRecords;
      journals[journal.source] = {
        endpoint: result.endpoint,
        status: fetchedStatus(result.rawRecords),
        group: journal.group,
        title: journal.title,
        totalResults: result.totalResults,
        visibleRecords: result.papers.length,
        error: null,
      };
    } catch (error) {
      records[journal.source] = [];
      journals[journal.source] = {
        endpoint: `https://api.crossref.org/journals/${journal.issn}/works`,
        status: "error",
        group: journal.group,
        title: journal.title,
        totalResults: 0,
        visibleRecords: 0,
        error: error.message,
      };
    }

    await sleep(750);
  }

  return { papers, records, journals };
}

function previousCatalogLookup(previousCatalog) {
  const byId = new Map();
  const byDoi = new Map();

  for (const paper of previousCatalog?.papers ?? []) {
    if (paper.id) {
      byId.set(paper.id, paper);
    }

    const doi = normalizeDoi(paper.identifiers?.doi);

    if (doi) {
      byDoi.set(doi, paper);
    }
  }

  return { byId, byDoi };
}

export function preservePreviousJel(papers, previousCatalog) {
  const { byId, byDoi } = previousCatalogLookup(previousCatalog);
  return papers.map(paper => {
    const previous = byId.get(paper.id) ?? byDoi.get(normalizeDoi(paper.identifiers?.doi));
    return previous?.jelSource === "repec" && previous.jelCodes?.length
      ? { ...paper, jelCodes: previous.jelCodes, jelSource: "repec" } : paper;
  });
}

export async function enrichJel(papers, {
  limit = Number(process.env.JEL_FETCH_LIMIT ?? 250),
  recheckDays = Number(process.env.JEL_RECHECK_DAYS ?? 14),
  checks = {},
  today = TODAY,
  onProgress = () => {},
} = {}) {
  let requests = 0;
  let failures = 0;
  let stopped = "";
  const cutoff = Date.parse(today) - recheckDays * DAY_MS;
  const needsJel = new Set(papers.filter(paper => !paper.jelCodes.length).map(paper => paper.id));
  for (const id of Object.keys(checks)) {
    if (!needsJel.has(id)) delete checks[id];
  }
  const candidates = papers.filter(paper => needsJel.has(paper.id) && !(Date.parse(checks[paper.id]) > cutoff));
  candidates.sort((a, b) => (checks[a.id] ?? "").localeCompare(checks[b.id] ?? "") ||
    b.date.localeCompare(a.date) || a.id.localeCompare(b.id));

  const status = code => {
    failures = code === 403 || code === 429 || code >= 500 ? failures + 1 : 0;
    if (failures >= 2) {
      const error = new Error(`Repeated IDEAS HTTP ${code}; stopping JEL requests`);
      error.jelStop = true;
      throw error;
    }
  };
  const fetchCodes = async url => {
    if (repecPageCache.has(url)) return repecPageCache.get(url).jelCodes;
    if (requests >= limit) return null;
    await sleep(350);
    requests++;
    let lastStatus;
    const page = await fetchRepecMetadata(url, code => {
      lastStatus = code;
      status(code);
    });
    return page?.jelCodes ?? (lastStatus === 404 ? [] : null);
  };
  try {
    for (const paper of candidates) {
      const journalUrl = crossrefJelUrls.get(normalizeDoi(paper.identifiers?.doi));
      const urls = unique([...ideasUrlsForPaper(paper), journalUrl].filter(Boolean));
      let checked = urls.length > 0;
      for (const url of urls) {
        const codes = await fetchCodes(url);
        checked &&= codes !== null;
        if (codes?.length) {
          paper.jelCodes = codes;
          paper.jelSource = "repec";
          delete checks[paper.id];
          onProgress(paper, url);
          break;
        }
      }
      if (checked && !paper.jelCodes.length) checks[paper.id] = today;
    }
  } catch (error) {
    stopped = error.message;
    console.warn(stopped);
  }
  return { requests, stopped };
}

export function preservePreviousAbstracts(papers, previousCatalog) {
  const { byId, byDoi } = previousCatalogLookup(previousCatalog);

  return papers.map((paper) => {
    if (hasInformativeText(paper.abstract, paper.title)) {
      return paper;
    }

    const previousPaper = byId.get(paper.id) ?? byDoi.get(normalizeDoi(paper.identifiers?.doi));

    if (!previousPaper || !hasInformativeText(previousPaper.abstract, paper.title)) {
      return paper;
    }

    return {
      ...paper,
      abstract: previousPaper.abstract,
      tldr: hasInformativeText(previousPaper.tldr, paper.title)
        ? previousPaper.tldr
        : buildTldr(previousPaper.abstract, paper.title),
      sourceNote: `${paper.sourceNote} Abstract preserved from a previous generated snapshot after the current refresh could not re-fetch an informative abstract.`,
    };
  });
}

function abstractOverrideLookup(overrides) {
  const byId = new Map();
  const byDoi = new Map();

  for (const override of overrides) {
    if (!hasInformativeText(override.abstract, override.title ?? "")) {
      continue;
    }

    if (override.id) {
      byId.set(override.id, override);
    }

    const doi = normalizeDoi(override.doi);

    if (doi) {
      byDoi.set(doi, override);
    }
  }

  return { byId, byDoi };
}

export function applyAbstractOverrides(papers, overrides) {
  const { byId, byDoi } = abstractOverrideLookup(overrides);

  return papers.map((paper) => {
    const override = byId.get(paper.id) ?? byDoi.get(normalizeDoi(paper.identifiers?.doi));

    if (!override || !hasInformativeText(override.abstract, paper.title)) {
      return paper;
    }

    const sourceLabel = override.sourceName || "manual abstract override";
    const sourceUrl = override.sourceUrl ? ` Source: ${override.sourceUrl}.` : "";

    return {
      ...paper,
      abstract: override.abstract,
      tldr: hasInformativeText(override.tldr, paper.title)
        ? override.tldr
        : buildTldr(override.abstract, paper.title),
      sourceNote: `${paper.sourceNote} Abstract filled from ${sourceLabel}.${sourceUrl}`,
    };
  });
}

export async function main() {
  ingestMetrics.reset();
  repecPageCache.clear();
  let previousCatalog = null;
  let abstractOverrides = [];

  try {
    previousCatalog = JSON.parse(await readFile(new URL("../src/generated/catalog.json", import.meta.url), "utf8"));
  } catch {
    previousCatalog = null;
  }

  try {
    abstractOverrides = JSON.parse(await readFile(new URL("../data/abstract-overrides.json", import.meta.url), "utf8"));
  } catch {
    abstractOverrides = [];
  }
  const readPrevious = async (path, fallback) => {
    try { return JSON.parse(await readFile(new URL(path, import.meta.url), "utf8")); }
    catch (error) { if (error.code === "ENOENT") return fallback; throw error; }
  };
  const previousArchive = await readPrevious("../src/generated/archive.json", { papers: [] });
  const previousAliases = await readPrevious("../src/generated/aliases.json", {});
  const previousSnapshot = await readPrevious("../data/generated/source-snapshot.json", null);
  const jelChecksPath = "../data/generated/jel-checks.json";
  const jelChecks = await readPrevious(jelChecksPath, {});
  const generatedAt = new Date().toISOString();
  const snapshot = {
    generatedAt,
    sources: {
      nber: {
        endpoint: NBER_URL,
        status: "unknown",
        totalResults: 0,
        records: [],
        error: null,
      },
      wps: {
        endpoint: WPS_URL,
        status: "unknown",
        totalResults: 0,
        records: [],
        error: null,
      },
      topJournals: {
        endpoint: "https://api.crossref.org/journals/{issn}/works",
        status: "unknown",
        fromDate: TOP_JOURNAL_FROM_DATE,
        untilDate: TODAY,
        journals: {},
        records: {},
        error: null,
      },
      cepr: {
        endpoint: CEPR_RSS_URL,
        listingEndpoint: CEPR_SEARCH_URL,
        status: "unknown",
        totalResults: 0,
        records: [],
        reason: null,
        fixtureRecords: 0,
        error: null,
      },
    },
  };

  let nberPapers = [];
  let wpsPapers = [];
  let topJournalPapers = [];
  let ceprPapers = [];

  try {
    const nber = await ingestMetrics.phase("NBER", () => ingestNber(previousCatalog, previousSnapshot?.sources?.nber?.records));
    nberPapers = nber.papers;
    snapshot.sources.nber.records = nber.rawRecords;
    snapshot.sources.nber.totalResults = nber.totalResults;
    snapshot.sources.nber.status = fetchedStatus(nber.rawRecords);
  } catch (error) {
    snapshot.sources.nber.status = "error";
    snapshot.sources.nber.error = error.message;
  }

  try {
    const wps = await ingestMetrics.phase("WPS", ingestWps);
    wpsPapers = wps.papers;
    snapshot.sources.wps.records = wps.rawRecords;
    snapshot.sources.wps.totalResults = wps.totalResults;
    snapshot.sources.wps.status = fetchedStatus(wps.rawRecords);
  } catch (error) {
    snapshot.sources.wps.status = "error";
    snapshot.sources.wps.error = error.message;
  }

  try {
    const topJournals = await ingestMetrics.phase("Top journals", () => ingestTopJournals(previousCatalog));
    topJournalPapers = topJournals.papers;
    snapshot.sources.topJournals.records = topJournals.records;
    snapshot.sources.topJournals.journals = topJournals.journals;
    snapshot.sources.topJournals.status = journalStatus(topJournals.journals);
  } catch (error) {
    snapshot.sources.topJournals.status = "error";
    snapshot.sources.topJournals.error = error.message;
  }

  try {
    const cepr = await ingestMetrics.phase("CEPR", ingestCepr);
    ceprPapers = cepr.papers;
    snapshot.sources.cepr.records = cepr.rawRecords;
    snapshot.sources.cepr.totalResults = cepr.totalResults;
    snapshot.sources.cepr.status = fetchedStatus(cepr.rawRecords);
    snapshot.sources.cepr.reason =
      "Using CEPR's official Discussion Papers RSS feed instead of direct HTML scraping.";
  } catch (error) {
    ceprPapers = previousCatalog ? [] : ceprFixtures;
    snapshot.sources.cepr.status = previousCatalog ? "error" : "fallback";
    snapshot.sources.cepr.fixtureRecords = ceprPapers.length;
    snapshot.sources.cepr.reason =
      previousCatalog ? "CEPR RSS ingestion failed; carrying forward previous papers." :
      "CEPR RSS ingestion failed; using local CEPR fixtures for this generated snapshot.";
    snapshot.sources.cepr.error = error.message;
  }

  const sourcePapers = [...nberPapers, ...wpsPapers, ...topJournalPapers, ...ceprPapers];
  const degraded = degradedSourceEntries(snapshot.sources, topJournalSources);
  const carried = carryForwardPapers({ previousCatalog, degradedSources: degraded.map(([source]) => source), currentPapers: sourcePapers });
  for (const [source, entry] of degraded) {
    entry.carriedForward = carried.filter((paper) => paper.versions[0]?.source === source).length;
  }
  sourcePapers.push(...carried);
  const canonicalization = canonicalizePapers(sourcePapers);
  const overriddenPapers = applyAbstractOverrides(canonicalization.papers, abstractOverrides);
  const preservedPapers = preservePreviousAbstracts(overriddenPapers, previousCatalog);

  const stable = assignStableIds({ papers: preservedPapers, previous: { catalog: previousCatalog, archive: previousArchive, aliases: previousAliases } });
  const retaggedPapers = preservePreviousJel(retagPapers(stable.papers, getRules()), previousCatalog);
  const jelResult = await ingestMetrics.phase("JEL", () => enrichJel(retaggedPapers, { checks: jelChecks }));
  const updatedArchive = updateArchive({ previousArchive, previousCatalog, currentPapers: retaggedPapers, aliases: stable.aliases });
  const linked = linkArchivedVersions({ papers: retaggedPapers, archive: updatedArchive, aliases: stable.aliases });
  const { archive } = linked;
  const aliases = Object.fromEntries(Object.entries(linked.aliases).filter(([, target]) =>
    retaggedPapers.some(p => p.id === target) || archive.papers.some(p => p.id === target)));

  const publishedMetrics = recountPublished(linked.papers, canonicalization, sourcePapers, snapshot.sources.topJournals.journals);

  const catalog = {
    generatedAt,
    papers: assignFirstSeen(linked.papers, { ...previousCatalog, aliases: { ...previousAliases, ...aliases } }, generatedAt),
    sourceStatus: snapshot.sources,
    canonicalization: publishedMetrics,
  };
  await ingestMetrics.phase("Artifact write", async () => {
    await writeArtifacts({ catalog, snapshot, archive, aliases });
    const checksById = Object.fromEntries(Object.entries(jelChecks).sort(([a], [b]) => a.localeCompare(b)));
    await writeFile(new URL(jelChecksPath, import.meta.url), `${JSON.stringify(checksById, null, 2)}\n`);
  });

  console.log(
    `Wrote catalog: ${publishedMetrics.canonicalRecords} canonical papers from ${publishedMetrics.sourceRecords} source records (${publishedMetrics.mergedRecords} merged); CEPR ${snapshot.sources.cepr.status} (${ceprPapers.length} visible)`,
  );
  await reportIngestMetrics(ingestMetrics, jelResult);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  await main();
}
