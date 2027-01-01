import * as lib from "@huggingface/transformers";
type Generate = (
  messages: { role: string; content: string }[],
  options: Record<string, unknown>,
) => Promise<
  { generated_text: string | { role: string; content: string }[] }[]
>;
let model: Promise<Generate> | undefined;
async function loadModel() {
  if (lib.env.backends.onnx.wasm) lib.env.backends.onnx.wasm.numThreads = 1;
  lib.env.allowLocalModels = false;
  lib.env.useBrowserCache = true;
  const create = lib.pipeline as unknown as (
    task: string,
    model: string,
    options: object,
  ) => Promise<Generate>;
  return create("text-generation", "HuggingFaceTB/SmolLM2-360M-Instruct", {
    device: "wasm",
    dtype: "q8",
    progress_callback: (event: {
      status: string;
      file?: string;
      progress?: number;
    }) => {
      if (
        event.status === "progress" &&
        event.file?.endsWith(".onnx") &&
        Number.isFinite(event.progress)
      )
        self.postMessage({
          note: "Downloading model · " + Math.floor(event.progress!) + "%",
        });
    },
  });
}
self.onmessage = async (
  event: MessageEvent<{ prompt: string; limit: number }>,
) => {
  const { prompt, limit } = event.data;
  try {
    const run = await (model ??= loadModel().catch((e) => {
      model = undefined;
      throw e;
    }));
    self.postMessage({ note: "Generating…" });
    const result = await run(
      [
        {
          role: "system",
          content:
            "You are an ecommerce editor. Write clear, concise copy in the language of the topic. Return only the draft.",
        },
        { role: "user", content: prompt },
      ],
      { max_new_tokens: limit, do_sample: false, repetition_penalty: 1.15 },
    );
    const raw = result[0]?.generated_text;
    const text =
      typeof raw === "string"
        ? raw
        : raw?.find((r) => r.role === "assistant")?.content;
    if (!text?.trim()) throw Error();

    self.postMessage({ text: text.trim() });
  } catch {
    self.postMessage({ failed: true });
  }
};
