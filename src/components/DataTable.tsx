"use client";
import {
  useMemo,
  useState,
  useEffect,
  useRef,
  isValidElement,
  type ReactNode,
} from "react";
import {
  ArrowDownUp,
  Columns3,
  Download,
  Copy,
  Search,
  X,
  Bookmark,
} from "lucide-react";
import { Expand } from "./ReportControls";
import { csvText } from "../lib/product-page";
export function exportCSV(name: string, rows: (string | number)[][]) {
  const el = document.createElement("a");
  el.download = name + ".csv";
  el.href = URL.createObjectURL(
    new Blob(["\ufeff", csvText(rows)], { type: "text/csv;charset=utf-8" }),
  );
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 2000);
}
function val(n: ReactNode): string {
  if (typeof n === "string" || typeof n === "number") return String(n);
  if (Array.isArray(n)) return n.map(val).join(" ");
  if (isValidElement<{ children?: ReactNode }>(n)) return val(n.props.children);
  return "";
}
function Cell({ value }: { value: ReactNode }) {
  const [copied, set] = useState(false);
  const v = val(value);
  if (/^https?:\/\/[^\s]+$/i.test(v))
    return (
      <div className="linkCell">
        <a href={v} title={v} target="_blank" rel="noreferrer">
          {v}
        </a>
        <button
          title="Copy URL"
          aria-label="Copy URL"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(v);
              set(true);
              setTimeout(() => set(false), 1200);
            } catch {
              window.prompt("Copy URL", v);
            }
          }}
        >
          {copied ? "✓" : <Copy size={13} />}
        </button>
      </div>
    );
  return <>{value ?? "N/A"}</>;
}
export function Drawer({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const top = window.scrollY;
    dialog.showModal();
    return () => {
      dialog.close();
      window.scrollTo(0, top);
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className="inspector" aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <div>
        <header>
          <h2>{title}</h2>
          <button aria-label="Close" onClick={close}>
            <X size={17} />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  );
}
type Entry = ReactNode[] | (() => ReactNode[]);
type View = {
  sequence?:number[]; reveal?:number[];
  hidden: number[];
  sizes: Record<number, number>;
  order: number;
  dir: number;
  limit: number;
};
export default function DataTable({
  columns,
  rows,
  bulk,
  selectionState,
  rowAction,toolbar,unavailable=[],
  name,
}: {
  unavailable?: number[];
  rowAction?:(keyword:string)=>ReactNode;
  toolbar?:(keys:string[])=>ReactNode;
  columns: string[];
  rows: Entry[];
  selectionState?: { keys: string[]; set: (keys: string[]) => void };
  bulk?: (keys: string[]) => void;
  name?: string;
}) {
  const key = "shopes:view:2:" + columns.join("|");
  const [view, apply] = useState<View>({
      hidden: [],
      sizes: {},
      order: -1,
      dir: 1,
      limit: 25,
    }),
    [term, search] = useState(""),
    [page, go] = useState(0),
    [chosen, pick] = useState(new Set<number>()),
    [column, index] = useState(-1),
    [op, operator] = useState("contains"),
    [notice, show] = useState("");
  const { hidden, sizes, order, dir, limit } = view;
  useEffect(() => {
    try {
      const v = localStorage.getItem(key);
      if (v) apply(JSON.parse(v));
    } catch {}
  }, [key]);
  useEffect(()=>{
    if(unavailable.includes(column)){index(-1);search("")}
    if(unavailable.includes(order))apply(v=>({...v,order:-1}))
  },[column,order,unavailable])
  const data = useMemo(
    () =>
      rows.map((row, id) => {
        const cells = typeof row === "function" ? row() : row;
        return { cells, id, text: cells.map(val) };
      }),
    [rows],
  );
  const fingerprint = useMemo(
    () => data.map((r) => r.text[0]).join("\n"),
    [data],
  );
  useEffect(() => {
    pick(new Set());
    go(0);
  }, [fingerprint, term, column, op]);
  const filtered = useMemo(() => {
    const q = term.toLowerCase().trim();
    const num = (v: string) => v.trim()?Number(v.replace(/[,%]/g, "")):NaN;
    const result = data.filter(
      (r) =>
        !q || (op==="excludes"?!(column<0?r.text:[r.text[column]||""]).some(v=>v.toLowerCase().includes(q)):
        (column < 0 ? r.text : [r.text[column] || ""]).some((v) =>
          op === "starts with"?v.toLowerCase().startsWith(q):op === "contains"
            ? v.toLowerCase().includes(q)
            : op === "equals"
              ? v.toLowerCase() === q
              : op === ">"
                ? num(v) > num(q)
                : num(v) < num(q),
        )),
    );
    if (order >= 0)
      result.sort((a, b) => {
        const x = a.text[order] || "",
          y = b.text[order] || "";
        if (["N/A", "—", ""].includes(x))
          return ["N/A", "—", ""].includes(y) ? 0 : 1;
        if (["N/A", "—", ""].includes(y)) return -1;
        return (
          dir *
          (Number.isFinite(num(x)) && Number.isFinite(num(y))
            ? num(x) - num(y)
            : x.localeCompare(y, undefined, { numeric: true }))
        );
      });
    return result;
  }, [data, term, column, op, order, dir]);
  const start = page * limit < filtered.length ? page * limit : 0,
    shown = filtered.slice(start, start + limit);
  const empty=useMemo(()=>columns.map((_,i)=>i).filter(i=>i>0&&data.length&&data.every(r=>["N/A","—",""].includes(r.text[i]))),[data,columns.length])
  const natural=columns.map((_,i)=>i)
  const sequence=view.sequence?.length===columns.length&&view.sequence[0]===0&&new Set(view.sequence).size===columns.length&&view.sequence.every(n=>natural.includes(n))?view.sequence:natural
  const ids=sequence.filter(i=>!hidden.includes(i)&&!unavailable.includes(i)&&(!empty.includes(i)||view.reveal?.includes(i)))
  function reorder(i:number,j:number){
   if(!i||!j||i===j||!sequence.includes(i)||!sequence.includes(j))return
   const next=sequence.filter(v=>v!==i);next.splice(sequence.indexOf(j),0,i);apply({...view,sequence:next})
  }
  const moving=useRef(0)
  const checked = selectionState
    ? new Set(
        data
          .filter((r) => selectionState.keys.includes(r.text[0]))
          .map((r) => r.id),
      )
    : chosen;
  const selection = filtered.filter((r) => checked.has(r.id));
  const all = shown.length > 0 && shown.every((r) => checked.has(r.id));
  function toggle(ids: number[], on: boolean) {
    if (selectionState) {
      const keys = new Set(selectionState.keys);
      for (const i of ids) {
        const key = data[i].text[0];
        if (on) keys.add(key);
        else keys.delete(key);
      }
      selectionState.set([...keys]);
      return;
    }
    const next = new Set(chosen);
    for (const i of ids)
      if (on) next.add(i);
      else next.delete(i);
    pick(next);
  }
  return (
    <div className="matrix">
      {toolbar?.((selection.length?selection:shown).map(r=>r.text[0]))}
      <div className="line">
        {(term||column!==-1||op!=="contains")&&<button type="button" onClick={()=>{search("");index(-1);operator("contains")}}>Reset filters</button>}
        {term&&<small role="status">{filtered.length} of {data.length} rows</small>}
        <label className="find">
          <Search size={14} />
          <input
            type="search"
            aria-label="Filter rows"
            placeholder="Filter rows"
            value={term}
            onChange={(e) => search(e.target.value)}
          />
        </label>
        <select
          aria-label="Filter column"
          value={column}
          onChange={(e) => index(+e.target.value)}
        >
          <option value={-1}>All columns</option>
          {columns.map((x, i) => unavailable.includes(i)?null:(
            <option key={i} value={i}>
              {x}
            </option>
          ))}
        </select>
        <select
          aria-label="Filter operator"
          value={op}
          onChange={(e) => operator(e.target.value)}
        >
          {["contains", "equals", "starts with", "excludes", ">", "<"].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <span className="push" />
        <Expand type="matrix"/>
        <details>
          <summary>
            <Columns3 size={14} /> Columns
          </summary>
          <div>
            {sequence.map(i=>unavailable.includes(i)?null:(
              <label key={i}>
                <input
                  disabled={!i}
                  type="checkbox"
                  checked={ids.includes(i)}
                  onChange={(e) =>
                    apply({
                      ...view,
                      reveal:e.target.checked?[...new Set([...(view.reveal||[]),i])]:(view.reveal||[]).filter(v=>v!==i),hidden: e.target.checked
                        ? hidden.filter((x) => x !== i)
                        : [...hidden, i],
                    })
                  }
                />
                {columns[i]} {empty.includes(i)?"(empty)":""}
              </label>
            ))}
            <button
              type="button"
              onClick={() => {
                try {
                  localStorage.setItem(key, JSON.stringify(view));
                  show("View saved on this device");
                } catch {
                  show("Storage unavailable");
                }
              }}
            >
              <Bookmark size={14} /> Save view
            </button>
            {notice}
          </div>
        </details>
        <button
          type="button"
          disabled={!filtered.length}
          onClick={() =>
            exportCSV(name || "shopes-report", [
              ids.map((i) => columns[i]),
              ...(selection.length ? selection : filtered).map((r) =>
                ids.map((i) => r.text[i] || ""),
              ),
            ])
          }
        >
          <Download size={14} /> {selectionState ? "Report CSV" : "CSV"}{" "}
          {selection.length || ""}
        </button>
        {bulk && (
          <button
            type="button"
            disabled={!selection.length}
            onClick={() => bulk(selection.map((r) => r.text[0]))}
          >
            Save keywords
          </button>
        )}
      </div>
      {term&&<div className="filterChip"><button type="button" onClick={()=>search("")}>{columns[column]||"All columns"} {op} “{term}” ×</button></div>}
      <div className="matrixScroll" tabIndex={0} aria-label="Scrollable report">
        <table
          style={{
            width: "100%",
            minWidth: ids.reduce(
              (n, i) => n + (sizes[i] || (!i ? 230 : 140)),
              40,
            ),
            tableLayout: "fixed",
          }}
        >
          <thead>
            <tr>
              <th>
                <input
                  aria-label="Select page"
                  type="checkbox"
                  checked={all}
                  onChange={(e) =>
                    toggle(
                      shown.map((r) => r.id),
                      e.target.checked,
                    )
                  }
                />
              </th>
              {ids.map((i) => (
                <th
                  key={i}
                  style={{ width: sizes[i] || (!i ? 230 : 140) }}
                  draggable={i!==0}
                  onDragStart={e=>{moving.current=i;e.dataTransfer.effectAllowed="move";e.dataTransfer.setData("text/plain",columns[i])}}
                  onDragOver={e=>{if(i&&moving.current)e.preventDefault()}}
                  onDragEnd={()=>{moving.current=0}}
                  onDrop={e=>{e.preventDefault();reorder(moving.current,i);moving.current=0}}
                  onKeyDown={e=>{if(e.altKey&&["ArrowRight","ArrowLeft"].includes(e.key)){e.preventDefault();reorder(i,ids[ids.indexOf(i)+(e.key==="ArrowRight"?1:-1)])}}}
                  title={i?"Drag or press Alt + Left / Right to move":undefined}
                  aria-sort={
                    order === i
                      ? dir > 0
                        ? "ascending"
                        : "descending"
                      : "none"
                  }
                >
                  <button
                    type="button"
                    onClick={() =>
                      apply({ ...view, order: i, dir: order === i ? -dir : 1 })
                    }
                  >
                    {columns[i]}{" "}
                    {order === i ? (
                      dir > 0 ? (
                        "↑"
                      ) : (
                        "↓"
                      )
                    ) : (
                      <ArrowDownUp size={11} />
                    )}
                  </button>
                  <i
                    title="Drag to resize"
                    onPointerDown={(e) => {
                      const x = e.clientX,
                        w = e.currentTarget.parentElement!.offsetWidth;
                      const move = (ev: PointerEvent) =>
                        apply({
                          ...view,
                          sizes: {
                            ...sizes,
                            [i]: Math.min(
                              620,
                              Math.max(106, w + ev.clientX - x),
                            ),
                          },
                        });
                      window.addEventListener("pointermove", move);
                      const done = () =>
                        window.removeEventListener("pointermove", move);
                      window.addEventListener("pointerup", done, {
                        once: true,
                      });
                      window.addEventListener("pointercancel", done, {
                        once: true,
                      });
                    }}
                  />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.id} aria-selected={checked.has(r.id)}>
                <td>
                  <input
                    type="checkbox"
                    aria-label={"Select row " + (r.id + 1)}
                    checked={checked.has(r.id)}
                    onChange={(e) => toggle([r.id], e.target.checked)}
                  />
                </td>
                {ids.map((i) => (
                  <td
                    key={i}
                    title={r.text[i]}
                    className={/^[+\-]?[\d,.]+%?$/.test(r.text[i]) ? "num" : ""}
                  >
                    {i===0&&rowAction? <div className="kwCell">{rowAction(r.text[0])}<Cell value={r.cells[i]}/></div>:<Cell value={r.cells[i]} />}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="line pager">
        <span>
          {filtered.length ? start + 1 : 0}–
          {Math.min(start + limit, filtered.length)} of{" "}
          {filtered.length.toLocaleString()}
        </span>
        <span className="push" />
        <select
          aria-label="Rows per page"
          value={limit}
          onChange={(e) => {
            apply({ ...view, limit: +e.target.value });
            go(0);
          }}
        >
          {[25, 50, 100, 250].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <button type="button" disabled={!start} onClick={() => go(page - 1)}>
          Previous
        </button>
        <button
          type="button"
          disabled={start + limit >= filtered.length}
          onClick={() => go(page + 1)}
        >
          Next
        </button>
      </div>
    </div>
  );
}
