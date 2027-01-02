import handler from "vinext/server/fetch-handler";
export * from "vinext/server/fetch-handler";
import { tick } from "../src/lib/monitor-store.ts";
import { readRank, readPublic } from "../src/lib/monitoring.ts";
import { fetchPublicHtml } from "../src/lib/audit/cloudflare-transport.ts";
import { connection } from "../src/lib/connections.ts";

export default {
  fetch(request, env, ctx) {
    return handler.fetch(request, env, ctx);
  },
  async scheduled(event, env) {
    const db = env.SHOPES_DB;
    await tick(
      db,
      async (job) =>
        job.kind === "rank"
          ? readRank(job, await connection(db, job.owner, "search").get())
          : readPublic(job, fetchPublicHtml),
      event.scheduledTime,
    );
  },
};
