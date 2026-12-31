import type { ReactNode } from "react";
import ShopesBrand from "./ShopesBrand";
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
  const tools = [
    ["/dashboard", "Dashboard"],
    ["/audit", "Site Audit"],
    ["/keyword-research", keywords],
    ["/product-intelligence", "Product Intelligence"],
    ["/backlink-maker", "Backlinks"],
  ];
  return (
    <header className={s.bar}>
      <div className={s.row}>
        <ShopesBrand />
        <details className={s.mobile}>
          <summary aria-label="Navigation">
            <Menu size={23} />
          </summary>
          <nav aria-label="Navigation">
            {[
              ...tools,
              ["/shops", "Shop Directory"],
              ["/ai-small", "Snippet Preview"],
              ["/blog", "Blog"],
            ].map(([href, name]) => (
              <a
                key={href}
                href={href}
                aria-current={active === href ? "page" : undefined}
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
                href === active && active === "/dashboard" ? "#overview" : href
              }
              aria-current={active === href ? "page" : undefined}
            >
              {name}
            </a>
          ))}
        </nav>
        <div className={s.user}>
          {menu ?? (
            <a href="/dashboard" className="account-link">
              My account
            </a>
          )}
        </div>
      </div>
    </header>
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
