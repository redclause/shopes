import type { Store } from "./monitor-store.ts";
export async function memberCode(owner: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode("shopes/report-reader/v1/" + owner),
  );
  return Array.from(new Uint8Array(buf).slice(0, 16), (x) =>
    x.toString(16).padStart(2, "0"),
  ).join("");
}
type Input = {
  action: string;
  project: string;
  viewer?: string;
  label?: string;
};
export async function access(
  db: Store,
  owner: string,
  b: Input,
  now = Date.now(),
) {
  const code = await memberCode(owner);
  const { action, project, viewer } = b;
  const all = async (sql: string, ...values: unknown[]) =>
    (
      await db
        .prepare(sql)
        .bind(...values)
        .all()
    ).results;
  if (action === "shared") {
    const reports = await all(
      `SELECT p.name,p.origin,p.market,p.language,a.expires,
 (SELECT score FROM snapshots WHERE owner=a.owner AND project=a.project AND kind='audit' ORDER BY saved DESC,id DESC LIMIT 1) health,
 (SELECT saved FROM snapshots WHERE owner=a.owner AND project=a.project AND kind='audit' ORDER BY saved DESC,id DESC LIMIT 1) audited,
 (SELECT rows FROM snapshots WHERE owner=a.owner AND project=a.project AND kind='search' ORDER BY saved DESC,id DESC LIMIT 1) queries,
 (SELECT saved FROM snapshots WHERE owner=a.owner AND project=a.project AND kind='search' ORDER BY saved DESC,id DESC LIMIT 1) searched,
 (SELECT count(*) FROM project_monitors WHERE owner=a.owner AND project=a.project AND due>0) active,
 (SELECT count(*) FROM project_monitors WHERE owner=a.owner AND project=a.project AND issue IS NOT NULL AND due>0) issues
 FROM report_access a JOIN projects p ON p.owner=a.owner AND p.id=a.project WHERE a.viewer=? AND a.expires>? ORDER BY a.expires DESC LIMIT 50`,
      code,
      now,
    );
    return { code, reports };
  }
  if (!project) return false;
  if (action !== "readers") {
    if (
      typeof viewer !== "string" ||
      !/^[a-f0-9]{32}$/.test(viewer) ||
      viewer === code
    )
      return false;
    if (action === "grant") {
      const name = typeof b.label === "string" ? b.label.trim() : "";
      if (!name || name.length > 48) return false;
      const r = await db
        .prepare(
          `INSERT OR IGNORE INTO report_access(owner,project,viewer,label,expires)
 SELECT owner,id,?,?,? FROM projects WHERE owner=? AND id=?
 AND (SELECT count(*) FROM report_access WHERE owner=? AND project=? AND expires>?)<10
 ON CONFLICT(owner,project,viewer) DO UPDATE SET expires=excluded.expires,label=excluded.label WHERE report_access.expires<=?`,
        )
        .bind(
          viewer,
          name,
          now + 30 * 86400000,
          owner,
          project,
          owner,
          project,
          now,
          now,
        )
        .run();
      if (!r.meta.changes) return false;
    } else if (action === "revoke") {
      const r = await db
        .prepare(
          "DELETE FROM report_access WHERE owner=? AND project=? AND viewer=?",
        )
        .bind(owner, project, viewer)
        .run();
      if (!r.meta.changes) return false;
    } else return false;
  }
  return {
    readers: await all(
      "SELECT viewer,label,expires FROM report_access WHERE owner=? AND project=? AND expires>? ORDER BY expires DESC LIMIT 10",
      owner,
      project,
      now,
    ),
  };
}
