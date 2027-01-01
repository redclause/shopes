import { queries } from "./store-reports.ts";

const base = "https://www.googleapis.com/webmasters/v3/sites";
export const scope = "https://www.googleapis.com/auth/webmasters.readonly";
async function request(token: string, path = "", body?: object) {
  const res =
    token === "stored"
      ? await fetch("/api/connections", {
          method: "POST",
          headers: {
            "X-Shopes-Connect": "1",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "report",
            service: "search",
            path,
            body,
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(35000),
        })
      : await fetch(base + path, {
          method: body ? "POST" : "GET",
          body: body ? JSON.stringify(body) : undefined,
          headers: {
            Authorization: "Bearer " + token,
            ...(body ? { "Content-Type": "application/json" } : {}),
          },
          redirect: "error",
          cache: "no-store",
          credentials: "omit",
          signal: AbortSignal.timeout(20000),
        });
  if (res.status === 403) {
    const detail = await res.json().catch(() => null);
    const info = JSON.stringify(detail?.error ?? {});
    if (
      /SERVICE_DISABLED|accessNotConfigured|has not been used|API is disabled/i.test(
        info,
      )
    )
      throw Error(
        "Search Console API is disabled for the Shopes Google Cloud project. Contact Shopes support.",
      );
    if (
      /ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions|insufficient authentication scopes/i.test(
        info,
      )
    )
      throw Error("Reconnect and grant read-only Search Console access.");
    if (/quota|rateLimitExceeded/i.test(info))
      throw Error("Search Console quota reached. Try later.");
    throw Error(
      path
        ? "This Google account cannot read the selected property. Choose another property or check its permissions."
        : "Google denied access to the property list. Reconnect with a Google account that has Search Console access.",
    );
  }
  if (!res.ok)
    throw Error(
      res.status === 401
        ? "Access expired. Connect again."
        : res.status === 429
          ? "Google quota reached. Try later."
          : "Google could not load the report (" + res.status + ").",
    );
  return res.json();
}
export async function properties(token: string): Promise<string[]> {
  const data = await request(token);
  return (data.siteEntry || [])
    .filter((s: { permissionLevel: string }) =>
      ["siteOwner", "siteFullUser", "siteRestrictedUser"].includes(
        s.permissionLevel,
      ),
    )
    .map((s: { siteUrl: string }) => s.siteUrl);
}
export async function performanceReport(
  token: string,
  site: string,
  days: number,
  filter: string,
  country = "",
  period?: { startDate: string; endDate: string },
  dimension: "query" | "page" | "country" | "date" | "device" = "query",
  exact = false,
  pageUrl = "",
) {
  const date = (offset: number) =>
    new Intl.DateTimeFormat("sv-SE", {
      timeZone: "America/Los_Angeles",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(Date.now() - offset * 86400000));
  const startDate = period?.startDate ?? date(days + 2),
    endDate = period?.endDate ?? date(3);
  const data = await request(
    token,
    "/" + encodeURIComponent(site) + "/searchAnalytics/query",
    {
      startDate,
      endDate,
      dimensions: [dimension],
      type: "web",
      rowLimit: pageUrl ? 250 : 25000,
      ...(filter || country || pageUrl
        ? {
            dimensionFilterGroups: [
              {
                filters: [
                  ...(filter
                    ? [
                        {
                          dimension: "query",
                          operator: exact ? "equals" : "contains",
                          expression: filter,
                        },
                      ]
                    : []),
                  ...(country
                    ? [
                        {
                          dimension: "country",
                          operator: "equals",
                          expression: country,
                        },
                      ]
                    : []),
                  ...(pageUrl
                    ? [
                        {
                          dimension: "page",
                          operator: "equals",
                          expression: pageUrl,
                        },
                      ]
                    : []),
                ],
              },
            ],
          }
        : {}),
    },
  );
  return {
    startDate,
    endDate,
    rows: queries(
      (data.rows || []).map(
        (r: {
          keys: string[];
          clicks: number;
          impressions: number;
          position: number;
        }) => ({
          query: r.keys[0],
          clicks: String(r.clicks),
          impressions: String(r.impressions),
          position: String(r.position),
        }),
      ),
    ),
  };
}

// Reuse the loaded report dates, even if the user opens a query after midnight.
export async function queryPages(
  token: string,
  site: string,
  dates: { startDate: string; endDate: string },
  query: string,
  country = "",
) {
  const data = await request(
    token,
    "/" + encodeURIComponent(site) + "/searchAnalytics/query",
    {
      startDate: dates.startDate,
      endDate: dates.endDate,
      dimensions: ["page"],
      type: "web",
      rowLimit: 25,
      dimensionFilterGroups: [
        {
          filters: [
            { dimension: "query", operator: "equals", expression: query },
            ...(country
              ? [
                  {
                    dimension: "country",
                    operator: "equals",
                    expression: country,
                  },
                ]
              : []),
          ],
        },
      ],
    },
  );
  const rows: {
    keys: string[];
    clicks: number;
    impressions: number;
    position: number;
  }[] = data.rows ?? [];
  return queries(
    rows.map((r) => ({
      query: r.keys[0],
      clicks: String(r.clicks),
      impressions: String(r.impressions),
      position: String(r.position),
    })),
  ).map(({ query: page, ...metrics }) => ({ page, ...metrics }));
}
