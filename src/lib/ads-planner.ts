export const markets = {
  "2840": "United States",
  "2826": "United Kingdom",
  "2124": "Canada",
  "2036": "Australia",
  "2276": "Germany",
  "2250": "France",
  "2724": "Spain",
  "2268": "Georgia",
};
export const languages = {
  "1000": "English",
  "1001": "German",
  "1002": "French",
  "1003": "Spanish",
  "1004": "Italian",
};
export const adsScope = "https://www.googleapis.com/auth/adwords";
export type PlanInput = {
  customer: string;
  manager: string;
  seed: string;
  url: string;
  market: string;
  language: string;
};

function account(s: string) {
  if (!/^(?:\d{10}|\d{3}-\d{3}-\d{4})$/.test(s.trim()))
    throw Error("Use a 10-digit Google Ads customer ID.");
  return s.trim().replaceAll("-", "");
}
export function planRequest(input: PlanInput) {
  const customer = account(input.customer);
  const manager = input.manager.trim() ? account(input.manager) : "";
  if (
    !Object.hasOwn(markets, input.market) ||
    !Object.hasOwn(languages, input.language)
  )
    throw Error("Choose a supported market and language.");
  const keywords = [
    ...new Set(
      input.seed
        .split(/[\n,]/)
        .map((s) => s.trim().replace(/\s+/g, " "))
        .filter(Boolean),
    ),
  ];
  if (
    keywords.length > 20 ||
    keywords.some((k) => k.length > 80 || k.split(" ").length > 10)
  )
    throw Error(
      "Use up to 20 phrases of at most 80 characters and 10 words each.",
    );
  const url = input.url.trim();
  if (url) {
    let u: URL;
    try {
      u = new URL(url);
    } catch {
      throw Error("Enter a valid product URL.");
    }
    if (
      url.length > 2048 ||
      u.protocol !== "https:" ||
      u.username ||
      u.password ||
      u.search ||
      u.hash ||
      !u.hostname.includes(".")
    )
      throw Error(
        "Use a public HTTPS page without credentials, query or fragment.",
      );
  }
  if (!keywords.length && !url)
    throw Error("Enter a product, service or public landing page.");
  return {
    customer,
    manager,
    body: {
      language: "languageConstants/" + input.language,
      geoTargetConstants: ["geoTargetConstants/" + input.market],
      keywordPlanNetwork: "GOOGLE_SEARCH",
      includeAdultKeywords: false,
      pageSize: 100,
      historicalMetricsOptions:{includeAverageCpc:true},
      ...(url
        ? keywords.length
          ? { keywordAndUrlSeed: { keywords, url } }
          : { urlSeed: { url } }
        : { keywordSeed: { keywords } }),
    },
  };
}
type Metric = string | number | undefined | null;
function number(v: Metric) {
  if (typeof v !== "number" && (typeof v !== "string" || !/^\d+$/.test(v)))
    return null;
  const n = Number(v);
  return Number.isSafeInteger(n) && n >= 0 ? n : null;
}
function bid(v: Metric) {
  const n = number(v);
  return n === null ? null : n / 1000000;
}
type Idea = {
  text: string;
  keywordIdeaMetrics?: {
    avgMonthlySearches?: Metric;
    averageCpcMicros?:Metric;
    competition?: string;
    lowTopOfPageBidMicros?: Metric;
    highTopOfPageBidMicros?: Metric;
    monthlySearchVolumes?: {
      year: Metric;
      month: string;
      monthlySearches: Metric;
    }[];
  };
};
export function report(results: Idea[], currency: string) {
  const months =
    "JANUARY FEBRUARY MARCH APRIL MAY JUNE JULY AUGUST SEPTEMBER OCTOBER NOVEMBER DECEMBER".split(
      " ",
    );
  const rows = results
    .slice(0, 100)
    .filter((r) => typeof r.text === "string" && r.text.trim())
    .map((r) => {
      const m = r.keywordIdeaMetrics;
      const history = (m?.monthlySearchVolumes ?? [])
        .flatMap((h) => {
          const year = number(h.year),
            month = months.indexOf(h.month) + 1;
          return year && month
            ? [
                {
                  date: year + "-" + String(month).padStart(2, "0"),
                  searches: number(h.monthlySearches),
                },
              ]
            : [];
        })
        .sort((a, b) => a.date.localeCompare(b.date))
        .slice(-12);
      return {
        keyword: r.text,
        volume: number(m?.avgMonthlySearches),
        cpc:bid(m?.averageCpcMicros),
        competition:
          m?.competition && ["LOW", "MEDIUM", "HIGH"].includes(m.competition)
            ? m.competition
            : null,
        low: bid(m?.lowTopOfPageBidMicros),
        high: bid(m?.highTopOfPageBidMicros),
        history,
      };
    });
  return { rows, currency, checkedAt: new Date().toISOString() };
}
export type Plan = ReturnType<typeof report>;
