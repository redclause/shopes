import { auth } from "../../../../auth";
import { connectionDB, connection, limit } from "../../../lib/connections";
import { metaOrigin } from "../../../lib/meta-session";
export const dynamic = "force-dynamic";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
};
const reply = (data: unknown, status = 200) =>
  Response.json(data, { headers, status });
export async function POST(req: Request) {
  const origin = metaOrigin();
  if (
    !origin ||
    req.headers.get("origin") !== origin ||
    req.headers.get("x-shopes-connect") !== "1" ||
    req.headers.get("content-type") !== "application/json"
  )
    return reply({}, 403);
  const session = await auth(),
    owner = (session as { workspace?: string } | null)?.workspace;
  if (!owner || !session?.user)
    return reply({ message: "Sign in to Shopes again." }, 401);
  try {
    if (Number(req.headers.get("content-length")) > 24000)
      return reply({}, 413);
    const raw = await req.text();
    if (raw.length > 24000) return reply({}, 413);
    const { action, service, code, path, body } = JSON.parse(raw);
    const db = await connectionDB();
    if (action === "status")
      return reply({
        search: await connection(db, owner, "search").active(),
        ads: await connection(db, owner, "ads").active(),
      });
    if (service !== "ads" && service !== "search") return reply({}, 400);
    const client = connection(db, owner, service);
    if (action === "disconnect") {
      await client.remove();
      return reply({ ok: true });
    }
    if (!(await limit(db, owner, "connections", 60)))
      return reply({ message: "Please try again in one minute." }, 429);
    if (
      action === "connect" &&
      typeof code === "string" &&
      code &&
      code.length < 4096
    ) {
      if (service === "ads" && process.env.SHOPES_ADS_PLANNER !== "true")
        return reply({}, 403);
      await client.connect(code, origin);
      return reply({ ok: true });
    }
    if (
      action === "report" &&
      service === "search" &&
      typeof path === "string" &&
      ((path === "" && !body) ||
        (/^\/[a-zA-Z0-9_.!~*'()%-]+\/searchAnalytics\/query$/.test(path) &&
          body &&
          typeof body === "object"))
    ) {
      const result = await fetch(
        "https://www.googleapis.com/webmasters/v3/sites" + path,
        {
          method: body ? "POST" : "GET",
          headers: {
            Authorization: "Bearer " + (await client.get()),
            "Content-Type": "application/json",
          },
          body: body ? JSON.stringify(body) : undefined,
          cache: "no-store",
          redirect: "manual",
          signal: AbortSignal.timeout(20000),
        },
      );
      if (result.status >= 300 && result.status < 400) return reply({}, 502);
      if (!result.ok) {
        const text = await result.text();
        const reason =
          text.match(
            /SERVICE_DISABLED|ACCESS_TOKEN_SCOPE_INSUFFICIENT|accessNotConfigured|insufficientPermissions|quota/i,
          )?.[0] || "unavailable";
        return reply({ error: { reason } }, result.status);
      }
      return new Response(result.body, {
        headers: { ...headers, "Content-Type": "application/json" },
      });
    }
    return reply({}, 400);
  } catch (e) {
    const reason = e instanceof Error ? e.message : "";
    if (reason === "Consent")
      return reply(
        {
          message:
            "Google did not issue offline access. Remove the old Shopes grant in your Google Account, then reconnect.",
        },
        409,
      );
    if (["Reconnect", "Permission"].includes(reason))
      return reply(
        { message: "Renew permission in Settings → Integrations." },
        401,
      );
    return reply({ message: "Connection unavailable. Try again later." }, 503);
  }
}
