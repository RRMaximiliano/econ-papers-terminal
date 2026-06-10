import { mkdir, readFile, writeFile } from "node:fs/promises";

const NBER_PER_PAGE = Number(process.env.NBER_PER_PAGE ?? 20);
const NBER_URL = `https://www.nber.org/api/v1/working_page_listing/contentType/working_paper/_/_/search?page=1&perPage=${NBER_PER_PAGE}&sortBy=public_date&sortOrder=desc`;
const WPS_ROWS = Number(process.env.WPS_ROWS ?? 20);
const WPS_URL = `https://search.worldbank.org/api/v3/wds?format=json&fl=*&rows=${WPS_ROWS}&os=0&sort=docdt%20desc&docty_exact=Policy%20Research%20Working%20Paper`;
const TOP_JOURNAL_ROWS = Number(process.env.TOP_JOURNAL_ROWS ?? 40);
const TOP_JOURNAL_FROM_DATE = process.env.TOP_JOURNAL_FROM_DATE ?? "2025-01-01";
const OPENALEX_MAILTO = process.env.OPENALEX_MAILTO ?? "";
const ELSEVIER_API_KEY = process.env.ELSEVIER_API_KEY ?? "";
const TODAY = new Date().toISOString().slice(0, 10);
const FETCH_TIMEOUT_MS = Number(process.env.FETCH_TIMEOUT_MS ?? 20000);
const missingAbstractPatterns = [
  /^Crossref metadata did not include an abstract/i,
  /^No abstract available/i,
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
let previousCatalog = null;
let abstractOverrides = [];

try {
  previousCatalog = JSON.parse(await readFile("src/generated/catalog.json", "utf8"));
} catch {
  previousCatalog = null;
}

try {
  abstractOverrides = JSON.parse(await readFile("data/abstract-overrides.json", "utf8"));
} catch {
  abstractOverrides = [];
}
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
    jelCodes: ["J21", "J60"],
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
    jelCodes: ["E24", "E60", "H53", "J22"],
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
    jelCodes: ["D1", "D62", "I28", "J13", "N3"],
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
    jelCodes: ["D72", "D73", "K40"],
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

const rules = {
  fields: [
    {
      tag: "Education",
      pattern:
        /\b(education|educational|school|schools|schooling|student|students|teacher|teachers|college|university|tuition|degree|degrees|enrollment|classroom|curriculum|test scores?|learning outcomes?|human capital training)\b/i,
    },
    {
      tag: "Labor",
      pattern:
        /\b(labo[u]?r|employment|employed|unemployment|wage|wages|earnings|income|worker|workers|hours worked|work hours|job|jobs|human capital|occupation|occupations|labor supply|labour supply|youth employment|child penalty|monopsony|firm-worker|workforce)\b/i,
    },
    {
      tag: "Public Finance",
      pattern:
        /\b(public finance|tax|taxes|taxation|income tax|corporate tax|fiscal|public debt|government debt|government spending|public spending|budget deficits?|municipal|public services?|public sector|subsidy|subsidies|transfer payments?|cash transfers?|social insurance|social security|medicare|medicaid|unemployment insurance|welfare programs?|pensions?|healthcare markets?|public procurement)\b/i,
    },
  ],
  methods: [
    {
      tag: "DiD",
      pattern:
        /\b(difference[- ]in[- ]differences|diff[- ]in[- ]diff|staggered adoption|staggered design|treated and control|treatment and control|policy rollout|rollout|expanded from|eligibility threshold|pre[- ]post)\b/i,
    },
    {
      tag: "IV",
      pattern: /\b(instrumental variable|instrument|instruments|2sls|two-stage least squares)\b/i,
    },
    {
      tag: "RD",
      pattern: /\b(regression discontinuity|discontinuity|cutoff|threshold)\b/i,
    },
    {
      tag: "RCT",
      pattern:
        /\b(randomized design|randomized controlled|randomized trial|randomised controlled|randomised trial|random assignment|randomly assigned|field experiment|online experiment|incentivized experiment|experimental evaluation|trial)\b/i,
    },
    {
      tag: "Event Study",
      pattern: /\b(event study|dynamic treatment|pre[- ]trend|pretrend)\b/i,
    },
    {
      tag: "Structural",
      pattern:
        /\b(structural|quantitative model|dynamic model|new keynesian|production function|estimate a model|calibrate|calibrated)\b/i,
    },
    {
      tag: "Theory",
      pattern: /\b(theory|theoretical model|model predicts|mechanism design|equilibrium|welfare theorem)\b/i,
    },
  ],
  datasets: [
    { tag: "CPS", pattern: /\b(current population survey|cps)\b/i },
    { tag: "ACS", pattern: /\b(american community survey|acs)\b/i },
    { tag: "IRS", pattern: /\b(irs|tax records?|tax return)\b/i },
    { tag: "LEHD", pattern: /\b(lehd|longitudinal employer-household dynamics)\b/i },
    { tag: "PSID", pattern: /\b(psid|panel study of income dynamics)\b/i },
    { tag: "NLSY", pattern: /\b(nlsy|national longitudinal survey)\b/i },
    { tag: "Survey", pattern: /\b(survey data|surveys|questionnaire|respondents?)\b/i },
    {
      tag: "Experiment",
      pattern: /\b(field experiment|online experiment|randomized|randomised|trial|experimental evaluation)\b/i,
    },
    { tag: "Administrative data", pattern: /\b(administrative|records?|registry|registries|panel of|holdings data)\b/i },
  ],
  outcomes: [
    { tag: "Employment", pattern: /\b(employment|employed|unemployment|jobs?)\b/i },
    { tag: "Wages", pattern: /\b(wage|wages|earnings|income|salary)\b/i },
    { tag: "Hours worked", pattern: /\b(hours worked|work hours|labor supply)\b/i },
    { tag: "College enrollment", pattern: /\b(college enrollment|enrollment)\b/i },
    { tag: "Degrees", pattern: /\b(degree|degrees|attainment|completion)\b/i },
    { tag: "Taxes", pattern: /\b(tax|taxes|taxation)\b/i },
    { tag: "Government debt", pattern: /\b(debt|borrowing costs?|bond spreads?)\b/i },
    { tag: "Inflation measurement", pattern: /\b(inflation|cpi|price index)\b/i },
    { tag: "Regulation", pattern: /\b(regulation|regulating|regulated|regulatory)\b/i },
    { tag: "Fertility", pattern: /\b(fertility|births?)\b/i },
  ],
  geography: [
    { tag: "United States", pattern: /\b(united states|u\.s\.|us |americans?|american)\b/i },
    { tag: "Tennessee", pattern: /\btennessee\b/i },
    { tag: "Chile", pattern: /\bchile\b/i },
    { tag: "Tanzania", pattern: /\btanzania|tanzanian\b/i },
    { tag: "Ukraine", pattern: /\bukraine|ukrainian\b/i },
    { tag: "Brazil", pattern: /\bbrazil|brazilian\b/i },
    { tag: "Africa", pattern: /\bafrica|african|sub-saharan africa\b/i },
    { tag: "East Asia and Pacific", pattern: /\beast asia|pacific\b/i },
    { tag: "South Asia", pattern: /\bsouth asia\b/i },
    { tag: "Cross-country", pattern: /\b(cross-country|countries|around the world|global)\b/i },
  ],
};

const jelRules = [
  { code: "I21", pattern: /\b(school|schools|test scores?|students?)\b/i },
  { code: "I22", pattern: /\b(college enrollment|enrollment|degree|degrees|attainment)\b/i },
  { code: "I23", pattern: /\b(college|university|community college)\b/i },
  { code: "I24", pattern: /\b(education inequality|school finance)\b/i },
  { code: "J21", pattern: /\b(employment|labor market|workers?|jobs?)\b/i },
  { code: "J22", pattern: /\b(hours|labor supply|work so much)\b/i },
  { code: "J24", pattern: /\b(human capital|skills?|training|degrees?)\b/i },
  { code: "J31", pattern: /\b(wage|wages|earnings|income)\b/i },
  { code: "J64", pattern: /\b(unemployment|job search)\b/i },
  { code: "J68", pattern: /\b(youth employment|training programme|training program|employment policy)\b/i },
  { code: "H24", pattern: /\b(income tax|labor supply and tax|taxation|taxes)\b/i },
  { code: "H52", pattern: /\b(government spending|public spending|education spending)\b/i },
  { code: "H63", pattern: /\b(government debt|public debt|municipal bond|borrowing costs?)\b/i },
  { code: "E31", pattern: /\b(inflation|cpi|price index)\b/i },
  { code: "E62", pattern: /\b(fiscal policy|government debt)\b/i },
  { code: "D72", pattern: /\b(election|elections|political economy)\b/i },
  { code: "K40", pattern: /\b(judicial|law|regulation)\b/i },
];

function stripHtml(value = "") {
  return decodeHtml(value.replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeHtml(value = "") {
  return value
    .replaceAll("&amp;", "&")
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

function cleanCrossrefAbstract(value = "") {
  return stripHtml(value).replace(/^Abstract\s+/i, "");
}

function normalizeComparableText(value = "") {
  return stripHtml(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function isTitleLikeText(value = "", title = "") {
  const normalizedValue = normalizeComparableText(value);
  const normalizedTitle = normalizeComparableText(title);

  return Boolean(normalizedValue && normalizedTitle && normalizedValue === normalizedTitle);
}

function hasInformativeText(value = "", title = "") {
  const text = stripHtml(value);

  if (text.length < 40 || isTitleLikeText(text, title)) {
    return false;
  }

  return !missingAbstractPatterns.some((pattern) => pattern.test(text));
}

const openAlexAbstractCache = new Map();
const openAlexTitleAbstractCache = new Map();
const nberTitleAbstractCache = new Map();
const repecAbstractCache = new Map();
const elsevierAbstractCache = new Map();

function openAlexWorkUrl(doi) {
  const params = OPENALEX_MAILTO ? `?mailto=${encodeURIComponent(OPENALEX_MAILTO)}` : "";
  return `https://api.openalex.org/works/doi:${encodeURIComponent(doi)}${params}`;
}

function abstractFromOpenAlexIndex(index) {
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

function authorKey(value = "") {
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

function hasAuthorOverlap(localAuthors, candidateAuthors) {
  const localKeys = new Set(localAuthors.map(authorKey).filter(Boolean));

  if (localKeys.size === 0 || candidateAuthors.length === 0) {
    return true;
  }

  return candidateAuthors.some((author) => localKeys.has(authorKey(author)));
}

function isOpenAlexTitleMatch(work, title) {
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

function extractElsevierAbstract(xml) {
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

function repecUrlFromCrossrefItem(source, item) {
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

function econPapersMirrorUrl(ideasUrl) {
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

function extractIdeasAbstract(html) {
  const abstractBody = firstMatch(html, /<div\s+id=["']abstract-body["']>\s*([\s\S]*?)\s*<\/div>/i);

  if (abstractBody) {
    return stripHtml(abstractBody);
  }

  const description = extractMeta(html, "description").replace(/^Downloadable\s+\(with restrictions\)!\s*/i, "");
  return stripHtml(description);
}

function extractEconPapersAbstract(html) {
  const citationAbstract = firstMatch(
    html,
    /<meta\s+name=["']citation_abstract["']\s+content=["']([^"']*)["']\s*\/?>/i,
  );

  if (citationAbstract) {
    return stripHtml(citationAbstract);
  }

  return stripHtml(firstMatch(html, /Abstract:\s*([\s\S]*?)(?:<p>|<br|<meta|<\/td>)/i));
}

async function fetchRepecPageAbstract(url, extractor) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetchWithTimeout(url, {
        headers: {
          accept: "text/html,*/*;q=0.5",
          "user-agent": "Mozilla/5.0 econ-papers-terminal/0.1 (+local prototype)",
        },
      });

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
      const abstract = extractor(html);

      if (abstract) {
        return abstract;
      }
    } catch {
      // Retry transient source failures, then fall through to the next mirror.
    }

    await sleep(350 * (attempt + 1));
  }

  return "";
}

async function fetchRepecAbstract({ source, item, title }) {
  const url = repecUrlFromCrossrefItem(source, item);

  if (!url) {
    return "";
  }

  if (repecAbstractCache.has(url)) {
    return repecAbstractCache.get(url);
  }

  try {
    let abstract = await fetchRepecPageAbstract(url, extractIdeasAbstract);

    if (!hasInformativeText(abstract, title)) {
      const mirrorUrl = econPapersMirrorUrl(url);
      abstract = mirrorUrl ? await fetchRepecPageAbstract(mirrorUrl, extractEconPapersAbstract) : "";
    }

    const informativeAbstract = hasInformativeText(abstract, title) ? abstract : "";
    repecAbstractCache.set(url, informativeAbstract);
    return informativeAbstract;
  } catch {
    repecAbstractCache.set(url, "");
    return "";
  }
}

async function resolveJournalAbstract({ crossrefAbstract, doi, item, source, title, authors }) {
  if (hasInformativeText(crossrefAbstract, title)) {
    return crossrefAbstract;
  }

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
      });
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

function allMatches(text, regex) {
  return Array.from(text.matchAll(regex), (match) => decodeHtml(match[1]));
}

function firstMatch(text, regex) {
  return decodeHtml(text.match(regex)?.[1] ?? "");
}

function extractXml(node, tagName) {
  return stripHtml(
    firstMatch(node, new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, "i")),
  );
}

function extractRssItems(xml) {
  return Array.from(xml.matchAll(/<item>([\s\S]*?)<\/item>/gi), (match) => match[1]);
}

function extractMeta(html, name) {
  return firstMatch(
    html,
    new RegExp(`<meta\\s+name=["']${name}["']\\s+content=["']([^"']*)["']\\s*/?>`, "i"),
  );
}

function extractAllMeta(html, name) {
  return allMatches(
    html,
    new RegExp(`<meta\\s+name=["']${name}["']\\s+content=["']([^"']*)["']\\s*/?>`, "gi"),
  ).map(stripHtml);
}

function extractNberAbstract(html, fallback) {
  const intro = firstMatch(
    html,
    /<div class="page-header__intro-inner">\s*<p>\s*([\s\S]*?)\s*<\/p>/i,
  );
  return stripHtml(intro || fallback);
}

function parseDate(publicationDate, displayDate) {
  if (/^\d{4}\/\d{2}\/\d{2}$/.test(publicationDate)) {
    return publicationDate.replaceAll("/", "-");
  }

  const parsed = Date.parse(`${displayDate} 1`);
  if (!Number.isNaN(parsed)) {
    const date = new Date(parsed);
    return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-01`;
  }

  return new Date().toISOString().slice(0, 10);
}

function parseCrossrefDate(item) {
  const parts =
    item.published?.["date-parts"]?.[0] ??
    item["published-online"]?.["date-parts"]?.[0] ??
    item["published-print"]?.["date-parts"]?.[0] ??
    item.issued?.["date-parts"]?.[0] ??
    [];
  const [year, month = 1, day = 1] = parts;

  if (!year) {
    return TODAY;
  }

  return [
    String(year).padStart(4, "0"),
    String(month).padStart(2, "0"),
    String(day).padStart(2, "0"),
  ].join("-");
}

function tagWithRules(text, ruleSet) {
  return ruleSet.filter((rule) => rule.pattern.test(text)).map((rule) => rule.tag);
}

function inferJelCodes(text) {
  return jelRules.filter((rule) => rule.pattern.test(text)).map((rule) => rule.code);
}

function buildTldr(abstract, title = "") {
  if (!hasInformativeText(abstract, title)) {
    return "";
  }

  const firstSentence = abstract.match(/^(.+?[.!?])\s/)?.[1] ?? abstract;
  const compact = firstSentence.length > 220 ? `${firstSentence.slice(0, 217).trim()}...` : firstSentence;
  return compact;
}

function unique(values) {
  return Array.from(new Set(values.filter(Boolean)));
}

function uniqueBy(values, keyFn) {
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

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(url, options = {}) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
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

function buildReasonChips({ source, fields, methods, datasets, newThisWeek, hasPdf }) {
  return unique([
    source,
    ...fields.slice(0, 2),
    ...methods.filter((method) => method !== "Descriptive").slice(0, 2),
    ...datasets.slice(0, 1),
    newThisWeek ? "New" : "",
    hasPdf ? "PDF link" : "",
  ]);
}

function parseWorldBankAuthors(authors) {
  if (!authors || typeof authors !== "object") {
    return [];
  }

  return Object.values(authors)
    .map((entry) => entry?.author)
    .filter(Boolean)
    .map(stripHtml);
}

function parseWorldBankAbstract(abstracts) {
  if (!abstracts || typeof abstracts !== "object") {
    return "";
  }

  return stripHtml(abstracts["cdata!"] ?? "");
}

function parseWorldBankDate(docdt) {
  if (typeof docdt === "string" && /^\d{4}-\d{2}-\d{2}/.test(docdt)) {
    return docdt.slice(0, 10);
  }

  return new Date().toISOString().slice(0, 10);
}

function parseRssDate(pubDate) {
  const parsed = Date.parse(pubDate);
  if (Number.isNaN(parsed)) {
    return TODAY;
  }

  return new Date(parsed).toISOString().slice(0, 10);
}

function parseCeprAuthors(value) {
  return value
    .split(/\s*,\s*/)
    .map(stripHtml)
    .filter(Boolean);
}

function parseCeprTitle(value, sourceId) {
  return stripHtml(value).replace(new RegExp(`^${sourceId}\\s+`, "i"), "");
}

function crossrefAuthors(authors = []) {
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

function normalizeAscii(value = "") {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

function normalizeDoi(value = "") {
  return String(value)
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .trim()
    .toLowerCase();
}

function titleKey(title = "") {
  return normalizeAscii(title)
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\b(the|a|an|and|of|in|for|to|from|with|on|by|at)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function firstAuthorKey(authors = []) {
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

function slugify(value = "") {
  return normalizeAscii(value)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function crossrefLabel(item, journalTitle) {
  const volume = item.volume ? ` ${item.volume}` : "";
  const issue = item.issue ? `(${item.issue})` : "";
  const pages = item.page ? `:${item.page}` : "";
  return `${journalTitle}${volume}${issue}${pages}`;
}

function isResearchArticleCandidate(title) {
  return !/\b(front matter|back matter|erratum|correction|annual reports?|report of the|volume contents|index|editorial board)\b/i.test(
    title,
  );
}

function identifiersForPaper(paper) {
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

function matchKeysForPaper(paper) {
  const identifiers = identifiersForPaper(paper);
  return unique([
    identifiers.doi ? `doi:${identifiers.doi}` : "",
    identifiers.titleKey && identifiers.firstAuthorKey
      ? `title-author:${identifiers.titleKey}:${identifiers.firstAuthorKey}`
      : "",
  ]);
}

function choosePrimaryPaper(group) {
  return [...group].sort((a, b) => {
    const abstractDelta = b.abstract.length - a.abstract.length;
    if (Math.abs(abstractDelta) > 120) {
      return abstractDelta;
    }

    return b.date.localeCompare(a.date);
  })[0];
}

function canonicalIdForGroup(group, primary, identifiers) {
  if (group.length === 1) {
    return primary.id;
  }

  if (identifiers.doi) {
    return `paper-${slugify(identifiers.doi)}`;
  }

  return `paper-${slugify(`${primary.title}-${firstAuthorKey(primary.authors)}`)}`;
}

function mergePaperGroup(group) {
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
    jelCodes,
    reasonChips,
    versions,
    identifiers,
    sourceNote:
      group.length === 1
        ? primary.sourceNote
        : `Canonical paper dossier merged from ${sourceChips.join(", ")} records using DOI/title-author matching. Field, method, dataset, outcome, geography, and JEL chips are deterministic dictionary tags, not source-provided classifications.`,
  };
}

function canonicalizePapers(papers) {
  const groups = [];
  const keyToGroupIndex = new Map();

  for (const paper of papers) {
    const keys = matchKeysForPaper(paper);
    const groupIndexes = unique(keys.map((key) => keyToGroupIndex.get(key)))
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

function previousCatalogLookup() {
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

function preservePreviousAbstracts(papers) {
  const { byId, byDoi } = previousCatalogLookup();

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

function abstractOverrideLookup() {
  const byId = new Map();
  const byDoi = new Map();

  for (const override of abstractOverrides) {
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

function applyAbstractOverrides(papers) {
  const { byId, byDoi } = abstractOverrideLookup();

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

async function ingestNber() {
  const data = await fetchJson(NBER_URL);
  const papers = [];
  const rawRecords = [];

  for (const item of data.results) {
    const listingUrl = new URL(item.url, "https://www.nber.org").toString();
    const sourceId = item.url.split("/").pop();
    let detailHtml = "";
    let detailError = null;

    try {
      detailHtml = await fetchText(listingUrl);
    } catch (error) {
      detailError = error.message;
    }

    const title = stripHtml(extractMeta(detailHtml, "citation_title") || item.title);
    const authors = extractAllMeta(detailHtml, "citation_author");
    const publicationDate = extractMeta(detailHtml, "citation_publication_date");
    const doi = extractMeta(detailHtml, "citation_doi");
    const pdfUrl = extractMeta(detailHtml, "citation_pdf_url");
    const abstract = extractNberAbstract(detailHtml, item.abstract);
    const date = parseDate(publicationDate, item.displaydate);
    const text = `${title} ${abstract}`;
    const fields = tagWithRules(text, rules.fields);
    const methods = unique(tagWithRules(text, rules.methods));
    const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
    const datasets = unique(tagWithRules(text, rules.datasets));
    const outcomes = unique(tagWithRules(text, rules.outcomes));
    const geography = unique(tagWithRules(text, rules.geography));
    const jelCodes = unique(inferJelCodes(text));

    rawRecords.push({
      source: "NBER",
      title,
      authors: authors.length > 0 ? authors : item.authors.map(stripHtml),
      date,
      displayDate: item.displaydate,
      abstract,
      url: listingUrl,
      sourceId,
      doi,
      pdfUrl,
      newThisWeek: Boolean(item.newthisweek),
      detailStatus: detailError ? "error" : "ok",
      detailError,
    });

    if (fields.length === 0) {
      continue;
    }

    papers.push({
      id: `nber-${sourceId}`,
      title,
      authors: authors.length > 0 ? authors : item.authors.map(stripHtml),
      year: Number(date.slice(0, 4)),
      date,
      abstract,
      tldr: buildTldr(abstract),
      fields,
      methods: finalMethods,
      datasets,
      outcomes,
      geography,
      jelCodes,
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
        firstAuthorKey: firstAuthorKey(authors.length > 0 ? authors : item.authors.map(stripHtml)),
        sourceIds: [sourceId],
      },
      versions: [
        {
          source: "NBER",
          label: `Working Paper ${sourceId}`,
          date,
          url: listingUrl,
          pdfUrl: pdfUrl || undefined,
          sourceId,
        },
      ],
      sourceNote: `Generated from NBER listing and detail-page metadata. Field, method, dataset, outcome, geography, and JEL chips are deterministic dictionary tags, not source-provided classifications.${doi ? ` DOI: ${doi}.` : ""}`,
    });
  }

  return { papers, rawRecords, totalResults: data.totalResults };
}

async function ingestWps() {
  const data = await fetchJson(WPS_URL);
  const documents = Object.values(data.documents ?? {}).filter((document) => document.id);
  const papers = [];
  const rawRecords = [];

  for (const item of documents) {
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
    const jelCodes = unique(inferJelCodes(text));

    rawRecords.push({
      source: "WPS",
      title,
      authors,
      date,
      abstract,
      url: item.url,
      pdfUrl: item.pdfurl,
      sourceId,
      doi: item.dois,
      topics: item.topicv3_name,
      documentType: item.docty,
    });

    if (fields.length === 0) {
      continue;
    }

    papers.push({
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
      jelCodes,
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
          url: item.url,
          pdfUrl: item.pdfurl || undefined,
          sourceId,
        },
      ],
      sourceNote: `Generated from the World Bank Documents & Reports API. Field, method, dataset, outcome, geography, and JEL chips are deterministic dictionary tags, not source-provided classifications.${item.dois ? ` DOI: ${item.dois}.` : ""}`,
    });
  }

  return { papers, rawRecords, totalResults: data.total };
}

async function ingestCepr() {
  const xml = await fetchText(CEPR_RSS_URL);
  const items = extractRssItems(xml);
  const papers = [];
  const rawRecords = [];

  for (const item of items) {
    const sourceId = extractXml(item, "cepr:dp_number");
    const title = parseCeprTitle(extractXml(item, "title"), sourceId);
    const abstract = extractXml(item, "description");
    const authors = parseCeprAuthors(extractXml(item, "dc:creator"));
    const date = parseRssDate(extractXml(item, "pubDate"));
    const url = extractXml(item, "link");
    const programmeAreas = extractXml(item, "cepr:programme_areas");
    const text = `${title} ${abstract} ${programmeAreas}`;
    const fields = tagWithRules(text, rules.fields);
    const methods = unique(tagWithRules(text, rules.methods));
    const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
    const datasets = unique(tagWithRules(text, rules.datasets));
    const outcomes = unique(tagWithRules(text, rules.outcomes));
    const geography = unique(tagWithRules(text, rules.geography));
    const jelCodes = unique(inferJelCodes(text));

    rawRecords.push({
      source: "CEPR",
      title,
      authors,
      date,
      abstract,
      url,
      sourceId,
      programmeAreas,
    });

    if (!title || fields.length === 0) {
      continue;
    }

    papers.push({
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
      jelCodes,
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
      sourceNote: `Generated from CEPR's official Discussion Papers RSS feed. Field, method, dataset, outcome, geography, and JEL chips are deterministic dictionary tags, not source-provided classifications.${programmeAreas ? ` CEPR programme areas: ${programmeAreas}.` : ""}`,
    });
  }

  return { papers, rawRecords, totalResults: items.length };
}

async function ingestTopJournal({ source, title: journalTitle, issn }) {
  const endpoint = `https://api.crossref.org/journals/${issn}/works?filter=type:journal-article,from-pub-date:${TOP_JOURNAL_FROM_DATE},until-pub-date:${TODAY}&sort=published&order=desc&rows=${TOP_JOURNAL_ROWS}`;
  const data = await fetchJson(endpoint);
  const papers = [];
  const rawRecords = [];

  for (const item of data.message.items ?? []) {
    const title = stripHtml(item.title?.[0] ?? "");
    const crossrefAbstract = cleanCrossrefAbstract(item.abstract ?? "");
    const date = parseCrossrefDate(item);
    const authors = crossrefAuthors(item.author);
    const doi = item.DOI;
    const abstract = await resolveJournalAbstract({ crossrefAbstract, doi, item, source, title, authors });
    const text = `${title} ${abstract} ${(item.subject ?? []).join(" ")}`;
    const fields = tagWithRules(text, rules.fields);
    const methods = unique(tagWithRules(text, rules.methods));
    const finalMethods = methods.length > 0 ? methods : ["Descriptive"];
    const datasets = unique(tagWithRules(text, rules.datasets));
    const outcomes = unique(tagWithRules(text, rules.outcomes));
    const geography = unique(tagWithRules(text, rules.geography));
    const jelCodes = unique(inferJelCodes(text));

    rawRecords.push({
      source,
      title,
      authors,
      date,
      abstract,
      url: item.URL,
      doi,
      journalTitle,
      volume: item.volume,
      issue: item.issue,
      page: item.page,
      subjects: item.subject,
    });

    if (!title || fields.length === 0 || !isResearchArticleCandidate(title)) {
      continue;
    }

    papers.push({
      id: `${source.toLowerCase()}-${String(doi ?? title)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "")}`,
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
      jelCodes,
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
          url: item.URL,
          sourceId: doi,
        },
      ],
      sourceNote: `Generated from Crossref metadata for ${journalTitle}. Missing Crossref abstracts are enriched from the optional Elsevier API, OpenAlex DOI/title matches, RePEc/IDEAS, and exact-title NBER working-paper matches when available; otherwise the generated catalog leaves the abstract empty. Field, method, dataset, outcome, geography, and JEL chips are deterministic dictionary tags, not journal-provided classifications.${doi ? ` DOI: ${doi}.` : ""}`,
    });
  }

  return {
    papers,
    rawRecords,
    totalResults: data.message["total-results"],
    endpoint,
  };
}

async function ingestTopJournals() {
  const papers = [];
  const records = {};
  const journals = {};

  for (const journal of topJournalSources) {
    try {
      const result = await ingestTopJournal(journal);
      papers.push(...result.papers);
      records[journal.source] = result.rawRecords;
      journals[journal.source] = {
        endpoint: result.endpoint,
        status: "ok",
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
  const nber = await ingestNber();
  nberPapers = nber.papers;
  snapshot.sources.nber.records = nber.rawRecords;
  snapshot.sources.nber.totalResults = nber.totalResults;
  snapshot.sources.nber.status = "ok";
} catch (error) {
  snapshot.sources.nber.status = "error";
  snapshot.sources.nber.error = error.message;
}

try {
  const wps = await ingestWps();
  wpsPapers = wps.papers;
  snapshot.sources.wps.records = wps.rawRecords;
  snapshot.sources.wps.totalResults = wps.totalResults;
  snapshot.sources.wps.status = "ok";
} catch (error) {
  snapshot.sources.wps.status = "error";
  snapshot.sources.wps.error = error.message;
}

try {
  const topJournals = await ingestTopJournals();
  topJournalPapers = topJournals.papers;
  snapshot.sources.topJournals.records = topJournals.records;
  snapshot.sources.topJournals.journals = topJournals.journals;
  snapshot.sources.topJournals.status = Object.values(topJournals.journals).some(
    (journal) => journal.status === "ok",
  )
    ? "ok"
    : "error";
} catch (error) {
  snapshot.sources.topJournals.status = "error";
  snapshot.sources.topJournals.error = error.message;
}

try {
  const cepr = await ingestCepr();
  ceprPapers = cepr.papers;
  snapshot.sources.cepr.records = cepr.rawRecords;
  snapshot.sources.cepr.totalResults = cepr.totalResults;
  snapshot.sources.cepr.status = "ok";
  snapshot.sources.cepr.reason =
    "Using CEPR's official Discussion Papers RSS feed instead of direct HTML scraping.";
} catch (error) {
  ceprPapers = ceprFixtures;
  snapshot.sources.cepr.status = "fallback";
  snapshot.sources.cepr.fixtureRecords = ceprFixtures.length;
  snapshot.sources.cepr.reason =
    "CEPR RSS ingestion failed; using local CEPR fixtures for this generated snapshot.";
  snapshot.sources.cepr.error = error.message;
}

const sourcePapers = [...nberPapers, ...wpsPapers, ...topJournalPapers, ...ceprPapers];
const canonicalization = canonicalizePapers(sourcePapers);
const overriddenPapers = applyAbstractOverrides(canonicalization.papers);
const preservedPapers = preservePreviousAbstracts(overriddenPapers);

const catalog = {
  generatedAt,
  papers: preservedPapers,
  sourceStatus: snapshot.sources,
  canonicalization: {
    sourceRecords: canonicalization.sourceRecords,
    canonicalRecords: canonicalization.canonicalRecords,
    mergedRecords: canonicalization.mergedRecords,
    mergedGroups: canonicalization.mergedGroups,
  },
};
const commandCatalog = preservedPapers.map((paper) => ({
  id: paper.id,
  title: paper.title,
  authors: paper.authors,
  fields: paper.fields,
  methods: paper.methods,
  datasets: paper.datasets,
  jelCodes: paper.jelCodes,
  versions: paper.versions,
}));
const listCatalog = preservedPapers.map((paper) => ({
  id: paper.id,
  title: paper.title,
  authors: paper.authors,
  year: paper.year,
  date: paper.date,
  tldr: paper.tldr,
  fields: paper.fields,
  methods: paper.methods,
  datasets: paper.datasets,
  outcomes: paper.outcomes,
  jelCodes: paper.jelCodes,
  reasonChips: paper.reasonChips,
  versions: paper.versions,
}));

await mkdir(new URL("../src/generated", import.meta.url), { recursive: true });
await mkdir(new URL("../public/generated", import.meta.url), { recursive: true });

await writeFile(
  new URL("../src/generated/catalog.json", import.meta.url),
  `${JSON.stringify(catalog, null, 2)}\n`,
);

await writeFile(
  new URL("../public/generated/source-snapshot.json", import.meta.url),
  `${JSON.stringify(snapshot, null, 2)}\n`,
);

await writeFile(
  new URL("../public/generated/command-catalog.json", import.meta.url),
  `${JSON.stringify(commandCatalog)}\n`,
);

await writeFile(
  new URL("../public/generated/list-catalog.json", import.meta.url),
  `${JSON.stringify(listCatalog)}\n`,
);

console.log(
  `Wrote catalog: ${canonicalization.canonicalRecords} canonical papers from ${canonicalization.sourceRecords} source records (${canonicalization.mergedRecords} merged); CEPR ${snapshot.sources.cepr.status} (${ceprPapers.length} visible)`,
);
