import { day, monitorTarget, type Job, type Reading } from "./monitoring.ts";
type Stmt = {
  bind(...args: unknown[]): Stmt;
  first(): Promise<unknown>;
  all(): Promise<{ results: unknown[] }>;
  run(): Promise<{ meta: { changes: number } }>;
};
export type Store = { prepare(sql: string): Stmt };
const fields = "id,kind,target,due,last_check,issue,history";
export async function manage(
  db: Store,
  owner: string,
  project: string,
  body: { action: string; kind?: string; target?: string; id?: string },
) {
  const stmt = (sql: string, ...args: unknown[]) =>
    db.prepare(sql).bind(owner, project, ...args);
  const { action, id } = body;
  if (action === "create") {
    const p = (await stmt(
      "SELECT origin FROM projects WHERE owner=? AND id=?",
    ).first()) as { origin: string } | null;
    if (!p) return false;
    const kind = body.kind || "";
    let target: string;
    try {
      target = monitorTarget(kind, body.target || "", p.origin);
    } catch {
      return false;
    }
    const r = await stmt(
      "INSERT OR IGNORE INTO project_monitors (owner,project,id,kind,target,due,revision) SELECT ?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM project_monitors WHERE owner=?)<12",
      crypto.randomUUID(),
      kind,
      target,
      Date.now(),
      crypto.randomUUID(),
      owner,
    ).run();
    if (!r.meta.changes) return false;
  } else if (action !== "list") {
    if (!id || typeof id !== "string") return false;
    const updated =
      action === "remove"
        ? await stmt(
            "DELETE FROM project_monitors WHERE owner=? AND project=? AND id=?",
            id,
          ).run()
        : action === "pause" || action === "resume"
          ? await db
              .prepare(
                "UPDATE project_monitors SET due=?,revision=? WHERE owner=? AND project=? AND id=? AND " +
                  (action === "pause" ? "due>0" : "due=0"),
              )
              .bind(
                action === "pause" ? 0 : Date.now(),
                crypto.randomUUID(),
                owner,
                project,
                id,
              )
              .run()
          : null;
    if (!updated?.meta.changes) return false;
  }
  return (
    await stmt(
      "SELECT " +
        fields +
        " FROM project_monitors WHERE owner=? AND project=? ORDER BY kind,target LIMIT 12",
    ).all()
  ).results;
}
export async function tick(
  db: Store,
  read: (job: Job) => Promise<Reading>,
  now = Date.now(),
) {
  const jobs = (
    await db
      .prepare(
        "SELECT m.*,p.origin FROM project_monitors m JOIN projects p ON m.owner=p.owner AND m.project=p.id WHERE m.due>0 AND m.due<=? ORDER BY m.due LIMIT 4",
      )
      .bind(now)
      .all()
  ).results as Job[];
  for (const job of jobs) {
    const token = crypto.randomUUID();
    const key = [job.owner, job.project, job.id];
    const lease = await db
      .prepare(
        "UPDATE project_monitors SET due=?,revision=? WHERE owner=? AND project=? AND id=? AND revision=? AND due=?",
      )
      .bind(now + day, token, ...key, job.revision, job.due)
      .run();
    if (!lease.meta.changes) continue;
    try {
      const sample = await read(job);
      const older = JSON.parse(job.history) as Reading[];
      const history = [
        sample,
        ...older.filter((x) => !sample.date || x.date !== sample.date),
      ].slice(0, 30);
      await db
        .prepare(
          "UPDATE project_monitors SET history=?,last_check=?,issue=NULL WHERE owner=? AND project=? AND id=? AND revision=?",
        )
        .bind(JSON.stringify(history), now, ...key, token)
        .run();
    } catch (e) {
      const code = e instanceof Error ? e.message : "";
      const issue =
        code === "Robots"
          ? "Excluded by robots.txt"
          : code === "Property"
            ? "Exact site access required"
            : code === "Reconnect"
              ? "Reconnect Organic Search"
              : "Check unavailable. Review the URL or permissions.";
      await db
        .prepare(
          "UPDATE project_monitors SET last_check=?,issue=? WHERE owner=? AND project=? AND id=? AND revision=?",
        )
        .bind(now, issue, ...key, token)
        .run();
    }
  }
}
