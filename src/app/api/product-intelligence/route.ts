import { fetchPublicHtml } from "../../../lib/audit/cloudflare-transport";
import { extractProduct } from "../../../lib/product-page";
import { NextResponse } from "next/server";
import { auth } from "../../../../auth";
import type { ProductData } from "../../../lib/product-intelligence";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function analyzeUrl(value: unknown): Promise<ProductData> {
  if (typeof value !== "string" || !value.trim() || value.length > 2048)
    throw new Error("Enter a product URL up to 2,048 characters long.");
  const input = value.trim().includes("://")
    ? value.trim()
    : "https://" + value.trim();
  const fetched = await fetchPublicHtml(new URL(input).toString());
  if (fetched.status !== 200)
    throw Error("Page unavailable (HTTP " + fetched.status + ").");
  return extractProduct(fetched.html, fetched.finalUrl);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!session?.user)
    return NextResponse.json(
      { error: "Sign in to analyze product pages." },
      { status: 401, headers: { "Cache-Control": "no-store" } },
    );
  try {
    const body = (await request.json()) as {
      url?: unknown;
      competitors?: unknown;
    };
    if (!body.url)
      return NextResponse.json(
        { error: "Enter a product URL to analyze." },
        { status: 400 },
      );
    const product = await analyzeUrl(body.url);
    const competitorsInput = Array.isArray(body.competitors)
      ? body.competitors.slice(0, 4)
      : [];
    const competitors: ProductData[] = await Promise.all(
      competitorsInput
        .filter(
          (candidate): candidate is string =>
            typeof candidate === "string" && Boolean(candidate.trim()),
        )
        .map(async (candidate) => {
          try {
            return await analyzeUrl(candidate);
          } catch (error) {
            return {
              url: candidate.slice(0, 2048),
              error: error instanceof Error ? error.message : "Fetch failed",
              source: "url" as const,
            };
          }
        }),
    );
    return NextResponse.json(
      {
        product,
        competitors,
        checkedAt: new Date().toISOString(),
        method: "bounded-html-and-structured-data",
        limitations: [
          "This analysis reads one public HTML page and its embedded metadata/JSON-LD; it does not render JavaScript or crawl linked pages.",
          "No paid AI model or external search API is connected. Recommendations are deterministic, evidence-based rules, not generated AI advice.",
          "Competitors are user-supplied URLs, not verified top-performing market products. No external traffic or sales data is available.",
          "Review sentiment is not inferred from a numeric rating. Customer-review text is not fetched from external review platforms.",
        ],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Product analysis could not be completed.";
    return NextResponse.json(
      { error: message },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }
}
