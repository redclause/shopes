"use client";
import { Info } from "lucide-react";
import {
  useId,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";

export default function InfoTip({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  const id = useId(),
    button = useRef<HTMLButtonElement>(null),
    tip = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const [open, set] = useState(false);
  function show() {
    window.clearTimeout(timer.current);
    set(true);
  }
  function leave() {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => set(false), 180);
  }
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useLayoutEffect(() => {
    if (!open) return;
    function place() {
      const anchor = button.current,
        box = tip.current;
      if (!anchor || !box) return;
      const r = anchor.getBoundingClientRect(),
        w = document.documentElement.clientWidth,
        h = window.innerHeight;
      if (r.bottom < 0 || r.top > h) {
        set(false);
        return;
      }
      const below = h - r.bottom - 16,
        above = r.top - 16;
      const down = below >= Math.min(360, box.scrollHeight) || below >= above;
      box.style.maxHeight =
        Math.max(40, Math.min(360, down ? below : above)) + "px";
      box.style.left =
        Math.max(10, Math.min(w - box.offsetWidth - 10, r.left - 12)) + "px";
      box.style.top =
        (down ? r.bottom + 6 : r.top - 6 - box.offsetHeight) + "px";
    }
    function dismiss(e: Event) {
      if (
        !button.current?.contains(e.target as Node) &&
        !tip.current?.contains(e.target as Node)
      )
        set(false);
    }
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        e.stopPropagation();
        set(false);
      }
    }
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    document.addEventListener("pointerdown", dismiss, true);
    document.addEventListener("keydown", key, true);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
      document.removeEventListener("pointerdown", dismiss, true);
      document.removeEventListener("keydown", key, true);
    };
  }, [open]);
  return (
    <>
      <button
        type="button"
        ref={button}
        className="shopesInfo"
        aria-label={title}
        aria-describedby={open ? id : undefined}
        aria-expanded={open}
        onMouseEnter={show}
        onMouseLeave={leave}
        onFocus={show}
        onBlur={leave}
        onClick={show}
      >
        <Info size={16} aria-hidden="true" />
      </button>
      {open &&
        createPortal(
          <div
            id={id}
            className="shopesTip"
            role="tooltip"
            ref={tip}
            onMouseEnter={show}
            onMouseLeave={leave}
          >
            <strong>{title}</strong>
            {children}
          </div>,
          document.body,
        )}
    </>
  );
}
