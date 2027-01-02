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
  let read = 0,
    write = 0,
    seen = false;
  function count<T>(result: T) {
    const meta = (
      result as { meta?: { rows_read?: number; rows_written?: number } }
    )?.meta;
    if (meta && typeof meta.rows_read === "number") {
      read += meta.rows_read;
      write += meta.rows_written || 0;
      seen = true;
    }
    return result;
  }
  const response = await workspaceRequest(
    req,
    session?.user ? owner : undefined,
    async () => {
      const db = await database();
      type Statement = ReturnType<Database["prepare"]>;
      const original = new WeakMap<Statement, Statement>();
      const wrap = (s: Statement): Statement => {
        const wrapped: Statement = {
          bind: (...args) => wrap(s.bind(...args)),
          first: () => s.first(),
          all: async () => count(await s.all()),
          run: async () => count(await s.run()),
        };
        original.set(wrapped, s);
        return wrapped;
      };
      return {
        prepare: (sql) => wrap(db.prepare(sql)),
        batch: async (statements) => {
          const results = await db.batch(
            statements.map((s) => original.get(s) ?? s),
          );
          if (Array.isArray(results)) results.forEach(count);
          return results;
        },
      };
    },
  );
  if (seen)
    response.headers.set(
      "Server-Timing",
      'read;desc="' + read + '",write;desc="' + write + '"',
    );
  return response;
}
export { handler as GET, handler as POST };
