import { auth } from "../../../../auth";
import { handlePlan } from "../../../lib/ads-handler";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return handlePlan(request, process.env.SHOPES_ADS_PLANNER === "true", async () => Boolean((await auth())?.user));
}
