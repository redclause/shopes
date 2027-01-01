import { clean, projectUrl } from "./workspace.ts";
type Statement = {
  bind(...args: unknown[]): Statement;
  first(): Promise<{ origin: string } | null>;
  all(): Promise<{ results: unknown[] }>;
  run(): Promise<{ meta: { changes: number } }>;
};
export type Database = {
  prepare(sql: string): Statement;
  batch(statements: Statement[]): Promise<unknown>;
};
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (error: string, status = 400) => json({ error }, status);
const latest = (kind: string, column: string) =>
  "(SELECT " +
  column +
  " FROM snapshots WHERE owner=p.owner AND project=p.id AND kind='" +
  kind +
  "' ORDER BY saved DESC,id DESC LIMIT 1)";
export async function workspaceRequest(
  req: Request,
  owner: string | undefined,
  database: () => Promise<Database>,
) {
  if (!owner) return fail("Sign in once more to enable account storage.", 401);
  const url = new URL(req.url);
  if (req.method === "POST") {
    const origin = req.headers.get("origin");
    if (
      !origin ||
      origin !== "https://" + req.headers.get("host") ||
      req.headers.get("content-type") !== "application/json"
    )
      return fail("Invalid request.", 403);
    if (Number(req.headers.get("content-length")) > 350000)
      return fail("Report too large.", 413);
  }
  try {
    const db = await database();
    const stmt = (sql: string, ...args: unknown[]) =>
      db.prepare(sql).bind(owner, ...args);
    if (req.method === "GET") {
      const project = url.searchParams.get("project");
      if (!project)
        return json(
          (
            await stmt(
              `SELECT id,name,origin,market,language,${latest("audit", "score")} score,${latest("search", "rows")} keywords,${latest("audit", "saved")} audited FROM projects p WHERE owner=? ORDER BY created DESC LIMIT 100`,
            ).all()
          ).results,
        );
      const id = url.searchParams.get("id");
      return json(
        (
          await stmt(
            "SELECT id,kind,rows,score,saved" +
              (id ? ",payload" : "") +
              " FROM snapshots WHERE owner=? AND project=?" +
              (id ? " AND id=?" : "") +
              " ORDER BY saved DESC,id DESC LIMIT 40",
            project,
            ...(id ? [id] : []),
          ).all()
        ).results,
      );
    }
    const raw = await req.text();
    if (raw.length > 350000) return fail("Report too large.", 413);
    const input = JSON.parse(raw);
    const { action, project, kind } = input;
    const id = crypto.randomUUID();
    if (action === "create") {
      const { name, market, language } = input;
      if (
        ![name, market, language].every(
          (v,i) => typeof v === "string" && v.trim() && v.length <= (i===0?80:6000),
        )
      )
        return fail("Check project fields.");
      const origin = projectUrl(input.url);
      const saved = await stmt(
        "INSERT OR IGNORE INTO projects(owner,id,origin,name,market,language,created) SELECT ?,?,?,?,?,?,? WHERE (SELECT count(*) FROM projects WHERE owner=?)<100",
        id,
        origin,
        name.trim(),
        market,
        language,
        Date.now(),
        owner,
      ).run();
      return saved.meta.changes
        ? json({ id })
        : fail("Store already saved or account limit reached.", 409);
    }
    if (typeof project !== "string") return fail("Select a project.");
    if (action === "deleteProject" || action === "deleteReport") {
      if (
        action === "deleteReport" &&
        (!input.id || typeof input.id !== "string")
      )
        return fail("Select a report.");
      if (action === "deleteReport")
        await stmt(
          "DELETE FROM snapshots WHERE owner=? AND project=? AND id=?",
          project,
          input.id,
        ).run();
      else
        await stmt(
          "DELETE FROM projects WHERE owner=? AND id=?",
          project,
        ).run();
      return json({ ok: true });
    }
    if (action !== "save") return fail("Unknown action.");
    const row = await stmt(
      "SELECT origin FROM projects WHERE owner=? AND id=?",
      project,
    ).first();
    if (!row) return fail("Project unavailable.", 404);
    let data;
    try {
      data = clean(kind, input.data, row.origin);
    } catch {
      return fail("Invalid report or mismatched project.");
    }
    const payload = JSON.stringify(data);
    if (new TextEncoder().encode(payload).length > 310000)
      return fail("Reduce the report size.", 413);
    await db.batch([
      stmt(
        "INSERT INTO snapshots(owner,project,id,kind,saved,rows,score,payload) VALUES(?,?,?,?,?,?,?,?)",
        project,
        id,
        kind,
        Date.now(),
        data.items.length,
        data.score,
        payload,
      ),
      stmt(
        "DELETE FROM snapshots WHERE owner=? AND project=? AND kind=? AND id IN (SELECT id FROM snapshots WHERE owner=? AND project=? AND kind=? ORDER BY saved DESC,id DESC LIMIT -1 OFFSET 20)",
        project,
        kind,
        owner,
        project,
        kind,
      ),
    ]);
    return json({ id });
  } catch (e) {
    return e instanceof SyntaxError ||
      (e instanceof TypeError && e.message.includes("Invalid URL"))
      ? fail("Invalid input.")
      : fail("Account storage is temporarily unavailable.", 503);
  }
}
