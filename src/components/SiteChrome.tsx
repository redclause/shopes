"use client";
import { tools, Controls, useScope } from "./Scope";
import type { ReactNode } from "react";
import ShopesBrand from "./ShopesBrand";
import Command from "./Command";
import { Menu } from "lucide-react";
import s from "./SiteChrome.module.css";

export function SiteHeader({
  active,
  menu,
  keywords = "Keyword Research",
}: {
  active: string;
  menu?: ReactNode;
  keywords?: string;
}) {
  const { state } = useScope();
  const here =
    active === "/dashboard" && ["rank", "explorer"].includes(state.hash)
      ? active + "#" + state.hash
      : active;
  return (
    <>
      <header className={s.bar}>
        <div className={s.row}>
          <ShopesBrand />
          <details className={s.mobile}>
            <summary aria-label="Navigation">
              <Menu size={23} />
            </summary>
            <nav
              aria-label="Navigation"
              onClick={(e) =>
                e.currentTarget.closest("details")?.removeAttribute("open")
              }
            >
              {[
                ...tools, ["/dashboard#monitors","Daily monitoring"],["/dashboard#research","Competitor research"], ["/dashboard#brand","Brand Radar"],["/dashboard#ai","AI Studio"],["/dashboard#history","Reports"],["/dashboard#actions","Action Center"],["/dashboard#integrations","Integrations"],
                ["/shops", "Shop Directory"],
                ["/ai-small", "Snippet Preview"],
                ["/blog", "Blog"],
              ].map(([href, name]) => (
                <a
                  key={href}
                  href={href}
                  aria-current={here === href ? "page" : undefined}
                >
                  {name}
                </a>
              ))}
            </nav>
          </details>
          <nav aria-label="Tools" className={s.desktop}>
            {tools.map(([href, name]) => (
              <a
                key={href}
                href={
                  href === active && active === "/dashboard"
                    ? "#overview"
                    : href
                }
                aria-current={here === href ? "page" : undefined}
              >
                {name}
              </a>
            ))}
          </nav>
          <Command/><div className={s.user}>
            {menu ?? (
              <a href="/dashboard" className="account-link">
                My account
              </a>
            )}
          </div>
        </div>
      </header>
      <Controls active={active} />
    </>
  );
}
export function SiteFooter() {
  return (
    <footer className="site-foot">
      <a href="/shops">Shop Directory</a>
      <a href="/ai-small">Snippet Preview</a>
      <a href="/blog">Blog</a>
      <a href="/privacy">Privacy</a>
      <a href="/terms">Terms</a>
      <a href="mailto:hello@shopes.online">Contact</a>
    </footer>
  );
}
