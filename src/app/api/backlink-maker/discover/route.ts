import { auth } from "../../../../../auth";
import { discover, domain } from "../../../backlink-maker/verification";
import { fetchPublicHtml } from "../../../../lib/audit/cloudflare-transport";
const respond = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req: Request) {
  if (!(await auth())?.user)
    return respond({ error: "Sign in to check referring pages." }, 401);
  try {
    const { source, domains } = await req.json();
    if (
      typeof source !== "string" ||
      source.length > 2048 ||
      !Array.isArray(domains) ||
      !domains.length ||
      domains.length > 5
    )
      return respond({ error: "Check the URLs." }, 400);
    const hosts = domains.map(domain);
    const page = await fetchPublicHtml(source, "crawl");
    if (page.status !== 200)
      return respond({ error: "HTTP " + page.status }, 422);
    return respond({
      ...discover(page.html, page.finalUrl, hosts),
      url: page.finalUrl,
      checked: new Date().toISOString(),
    });
  } catch (e) {
    return respond(
      { error: e instanceof Error ? e.message : "Unable to check source." },
      400,
    );
  }
}
