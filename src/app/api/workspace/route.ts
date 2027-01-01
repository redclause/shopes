import { auth } from "../../../../auth";
import { workspaceRequest, type Database } from "../../../lib/workspace-api";
export const dynamic = "force-dynamic";
async function database(): Promise<Database> {
  // @ts-ignore Provided by the Workers runtime, not the standalone Next.js server.
  const { env } = await import(/* webpackIgnore: true */ "cloudflare:workers");
  return env.SHOPES_DB;
}
async function handler(req: Request) {
  const session = await auth();
  const owner = (session as { workspace?: string } | null)?.workspace;
  return workspaceRequest(req, session?.user ? owner : undefined, database);
}
export { handler as GET, handler as POST };
