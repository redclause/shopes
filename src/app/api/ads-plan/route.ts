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
  let stage = "limits";
  try {
    const db = await connectionDB();
    if (!(await limit(db, owner, "planner", 12)))
      return fail("Try again in one minute.", 429);
    return await handlePlan(
      request,
      true,
      async () => true,
      async () => {
        stage = "access";
        const token = await connection(db, owner, "ads").get();
        stage = "planner";
        return token;
      },
    );
  } catch (error) {
    const reason = error instanceof Error ? error.message : "";
    if (stage === "access" && ["Reconnect", "Permission"].includes(reason))
      return fail(
        "Connect your advertiser account in Settings → Integrations.",
        401,
      );
    if (stage === "access")
      return fail(
        "Could not load saved access. Retry in one minute. (A2)",
        503,
      );
    return fail(
      stage === "limits"
        ? "Service unavailable. Retry in one minute. (A1)"
        : "Planner unavailable. Please retry. (A3)",
      503,
    );
  }
}
