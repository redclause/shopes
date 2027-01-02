export async function requestDraft(
  format: string,
  topic: string,
  facts: string,
  signal?: AbortSignal,
) {
  const response = await fetch("/api/generate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ format, topic, facts }),
    signal: signal || AbortSignal.timeout(45000),
  });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.text)
    throw Error(data?.message || "Generation unavailable. Try again later.");
  return data.text as string;
}
