import { auth } from "../../../../auth";
import { channelListings } from "../../../lib/channel-listings";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request) {
  return channelListings(
    request,
    process.env,
    async () => (await auth())?.user?.email,
  );
}
export const POST = GET;
