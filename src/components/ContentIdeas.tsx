"use client";
import { useState, useRef, useEffect } from "react";
import { X, Copy, Sparkles, Target, ArrowRight } from "lucide-react";
import { starterIdeas, parseIdeas } from "../lib/content-ideas";
import {classifyIntent} from "../app/keyword-research/engine";
import { requestDraft } from "../lib/request-draft";

export default function ContentIdeas({
  keyword,
  volume,
  close,
  write,
}: {
  keyword: string;
  volume?: number | null;
  close: () => void;
  write: (title: string, notes: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [topic, setTopic] = useState(keyword);
  const [items, setItems] = useState(() => starterIdeas(keyword).ideas);
  const [selected, pick] = useState(0),
    [message, say] = useState(""),
    [busy, wait] = useState(false),
    [generated, mark] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const current = items[selected];
  const [audience,setAudience]=useState(""),[goal,setGoal]=useState(""),[related,setRelated]=useState("")
  const brief=[current.description.trim(),audience.trim()&&"Audience · "+audience.trim(),goal.trim()&&"Goal · "+goal.trim(),related.trim()&&"Related phrases · "+related.trim()].filter(Boolean).join("\n")
  const slug=topic.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu,"-").replace(/^-|-$/g,"")
  const [available, enable] = useState<boolean>();
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    const check = new AbortController();
    fetch("/api/generate", { cache: "no-store", signal: check.signal })
      .then((r) => r.json())
      .then((d) => enable(d.configured === true))
      .catch(() => {
        if (!check.signal.aborted) enable(false);
      });
    return () => {
      check.abort();
      controller.current?.abort();
      dialog.close();
    };
  }, []);
  function edit(change: Partial<typeof current>) {
    setItems(items.map((x, i) => (i === selected ? { ...x, ...change } : x)));
    say("");
  }
  async function refine() {
    const task = new AbortController();
    controller.current = task;
    wait(true);
    say("Preparing titles and descriptions…");
    const timer = setTimeout(() => task.abort(), 45000);
    try {
      const res = await requestDraft(
        "Article ideas",
        topic.trim(),
        "",
        task.signal,
      );
      if (task.signal.aborted) return;
      try {
        setItems(parseIdeas(res));
      } catch {
        throw Error("The response was incomplete. Your edits are preserved.");
      }
      mark(true);
      pick(0);
      say("Review the suggestions before publishing.");
    } catch (e) {
      say(
        task.signal.aborted
          ? "Generation stopped."
          : e instanceof Error
            ? e.message
            : "Try again later.",
      );
    } finally {
      clearTimeout(timer);
      wait(false);
    }
  }
  const ready =
    !!topic.trim() &&
    !!current.title.trim() &&
    !!current.description.trim() &&
    !busy;
  return (
    <dialog
      className="ideaBox"
      aria-label="Content ideas"
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section>
        <header>
          <div>
            <small>
              <Target size={14} /> TARGET KEYWORD
            </small>
            <h2>{keyword}</h2>
          </div>
          <button aria-label="Close ideas" onClick={close}>
            <X size={18} />
          </button>
        </header>
        <div className="ideaBody">
          <label>
            Topic
            <input
              disabled={busy}
              value={topic}
              maxLength={180}
              onChange={(e) => {
                const t = e.target.value;
                setTopic(t);setAudience("");setGoal("");setRelated("");
                setItems(starterIdeas(t).ideas);
                pick(0);
                mark(false);
                say("");
              }}
            />
          </label>
          {starterIdeas(topic).short && (
            <p>Complete the phrase to make the suggestions more specific.</p>
          )}
          <small>Estimated intent · {classifyIntent(topic,/[ა-ჰ]/.test(topic)?"Georgian":"English")}</small>
          <div className="ideaMeta">
            <strong>
              {generated ? "AI suggestions" : "Editorial templates"}
            </strong>
            {volume != null && (
              <span>
                {volume.toLocaleString("en-US")} monthly searches for the target
                keyword
              </span>
            )}
          </div>
          <fieldset disabled={busy || !topic.trim()}>
            <legend>Choose a title</legend>
            {items.map((x, i) => (
              <label key={i} className={i === selected ? "chosen" : ""}>
                <input
                  type="radio"
                  name="angle"
                  checked={i === selected}
                  onChange={() => {
                    pick(i);
                    say("");
                  }}
                />
                {x.title || "Untitled"}
              </label>
            ))}
          </fieldset>
          <label>
            Edit title
            <input
              maxLength={180}
              disabled={busy || !topic.trim()}
              value={current.title}
              onChange={(e) => edit({ title: e.target.value })}
            />
          </label>
          <label>
            Short description
            <textarea
              rows={3}
              maxLength={650}
              disabled={busy || !topic.trim()}
              value={current.description}
              onChange={(e) => edit({ description: e.target.value })}
            />
          </label>
          <details>
           <summary>Customize the brief</summary>
           <label>Audience<input maxLength={80} value={audience} onChange={e=>setAudience(e.target.value)}/></label>
           <label>Content goal<input maxLength={80} value={goal} onChange={e=>setGoal(e.target.value)}/></label>
           <label>Related phrases<input maxLength={150} value={related} onChange={e=>setRelated(e.target.value)}/></label>
           <p>Suggested URL slug · {slug}</p>
           <button disabled={!ready} onClick={()=>{
            const link=document.createElement("a")
            link.download=(slug.slice(0,70)||"content")+"-brief.md"
            link.href=URL.createObjectURL(new Blob(["# "+current.title+"\n\n"+brief+"\n\n## SEO\n\nTarget keyword · "+topic+"\n\nSlug · "+slug+"\n\n## Editorial checklist\n\n- [ ] Check title and meta description\n- [ ] Organize H2 sections and H3 details\n- [ ] Verify examples, FAQs and internal links"],{type:"text/markdown;charset=utf-8"}))
            link.click();setTimeout(()=>URL.revokeObjectURL(link.href),1500)
           }}>Export brief</button>
          </details>
          {available ? (
            <div className="ideaMeta">
              <button
                disabled={!topic.trim()}
                onClick={() => (busy ? controller.current?.abort() : refine())}
              >
                <Sparkles size={14} />
                {busy ? "Stop" : "Suggest with AI"}
              </button>
              <small>
                Sends only the topic for AI processing. Replaces these
                suggestions.
              </small>
            </div>
          ) : available === false ? (
            <small>
              AI suggestions are paused until free server access is verified. You can edit and copy this brief.
            </small>
          ) : null}
          <span role="status">{message}</span>
        </div>
        <footer>
          <button
            disabled={!ready}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(
                  current.title + "\n\n" + brief,
                );
                say("Brief copied.");
              } catch {
                say("Select the title and description to copy them manually.");
              }
            }}
          >
            <Copy size={15} />
            Copy brief
          </button>
          <button
            className="nextIdea"
            disabled={!ready || current.title.length > 180}
            onClick={() =>
              write(current.title.trim(), brief)
            }
          >
            Open in editor
            <ArrowRight size={15} />
          </button>
        </footer>
      </section>
    </dialog>
  );
}
