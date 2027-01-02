import { access } from "../../../lib/report-access";
import { auth } from "../../../../auth";
import { connectionDB, limit } from "../../../lib/connections";
import { metaOrigin } from "../../../lib/meta-session";
import { manage, type Store } from "../../../lib/monitor-store";
export const dynamic = "force-dynamic";
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
export async function POST(req: Request) {
  const origin = metaOrigin();
  if (
    !origin ||
    req.headers.get("origin") !== origin ||
    req.headers.get("content-type") !== "application/json" ||
    Number(req.headers.get("content-length")) > 4096
  )
    return reply({}, 403);
  const user = await auth();
  const owner = (user as { workspace?: string } | null)?.workspace;
  if (!owner || !user?.user)
    return reply({ message: "Sign in again to access saved monitors." }, 401);
  try {
    const text = await req.text();
    if (text.length > 4096) return reply({}, 413);
    const b = JSON.parse(text);
    if (
      typeof b.project !== "string" ||
      (!b.project && b.action !== "shared") ||
      b.project.length > 80
    )
      return reply({}, 400);
    const db = await connectionDB();
    if (b.action !== "list" && !(await limit(db, owner, "monitors", 12)))
      return reply({ message: "Try again in a minute." }, 429);
    if (["grant", "readers", "shared", "revoke"].includes(b.action)) {
      const result = await access(db as unknown as Store, owner, b);
      return result
        ? reply(result)
        : reply(
            {
              message:
                "Check the member code, active readers and project. Up to 10 readers per project.",
            },
            400,
          );
    }
    const rows = await manage(db as unknown as Store, owner, b.project, b);
    return rows
      ? reply({ rows })
      : reply(
          {
            message:
              "Check the input, project, duplicates and the 12 monitor account limit.",
          },
          400,
        );
  } catch {
    return reply({ message: "Monitoring temporarily unavailable." }, 503);
  }
}
