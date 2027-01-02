import { auth } from "../../../../auth";
import { connectionDB, limit } from "../../../lib/connections";
import { metaOrigin } from "../../../lib/meta-session";
import { payload, generate } from "../../../lib/ai-generation";
export const dynamic = "force-dynamic";
export function GET(){
 return Response.json({configured:!!(process.env.SHOPES_FREE_AI_ACCOUNT_ID&&process.env.SHOPES_FREE_AI_TOKEN)},{headers:{"Cache-Control":"private, no-store"}})
}
export async function POST(request: Request) {
  const headers = { "Cache-Control": "private, no-store" };
  const fail = (message: string, status: number) =>
    Response.json({ message }, { status, headers });
  if (!metaOrigin() || request.headers.get("origin") !== metaOrigin())
    return fail("Use your workspace.", 403);
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json")
    return fail("Use JSON.", 415);
  const session = await auth(),
    owner = (session as { workspace?: string } | null)?.workspace;
  if (!session?.user || !owner) return fail("Sign in to Shopes again.", 401);
  const account = process.env.SHOPES_FREE_AI_ACCOUNT_ID,
    token = process.env.SHOPES_FREE_AI_TOKEN;
  const paused = () =>
    fail("Generation is paused until free AI access is verified.", 503);
  if (!account || !token) return paused();
  const reader = request.body?.getReader();
  if (!reader) return fail("Missing topic.", 400);
  const decoder = new TextDecoder();
  let bytes = 0,
    raw = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    bytes += value.length;
    if (bytes > 8192) {
      await reader.cancel();
      return fail("Shorten your notes.", 413);
    }
    raw += decoder.decode(value, { stream: true });
  }
  let input;
  try {
    input = payload(JSON.parse(raw + decoder.decode()));
  } catch {}
  if (!input) return fail("Check the topic, format and notes.", 400);
  try {
    if (!(await limit(await connectionDB(), owner, "generation", 3)))
      return fail("Try again in one minute.", 429);
    const result = await generate(
      input,
      account,
      token,
      AbortSignal.any([request.signal, AbortSignal.timeout(40000)]),
    );
    if (!result) return paused();
    if (result.limited)
      return fail("Free AI limit reached. Try again later.", 429);
    return Response.json(result, { headers });
  } catch {
    return fail("AI generation is unavailable. Try again later.", 503);
  }
}
