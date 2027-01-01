import { auth } from "../../../../auth";
import { handlePlan } from "../../../lib/ads-handler";
import { connectionDB, connection, limit } from "../../../lib/connections";
import { metaOrigin } from "../../../lib/meta-session";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const enabled = process.env.SHOPES_ADS_PLANNER === "true";
  const fail = (message: string, status: number) =>
    Response.json(
      { message },
      { status, headers: { "Cache-Control": "no-store" } },
    );
  if (
    !enabled ||
    !metaOrigin() ||
    request.headers.get("origin") !== metaOrigin()
  )
    return fail("Use your workspace.", 403);
  const session = await auth(),
    owner = (session as { workspace?: string } | null)?.workspace;
  if (!session?.user || !owner) return fail("Sign in to Shopes again.", 401);
  try {
    const db = await connectionDB();
    if (!(await limit(db, owner, "planner", 12)))
      return fail("Try again in one minute.", 429);
    if (!request.headers.has("authorization")) {
      const headers = new Headers(request.headers);
      headers.set(
        "Authorization",
        "Bearer " + (await connection(db, owner, "ads").get()),
      );
      request = new Request(request, { headers });
    }
    return await handlePlan(request, true, async () => true);
  } catch {
    return fail("Reconnect in Settings → Integrations.", 401);
  }
}
