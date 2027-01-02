import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export default function NotFound() {
  return (
    <>
      <SiteHeader active="" />
      <main className="work"><section className="paper recovery"><small>404 · SHOPES</small>
        <h1>Page not found</h1>
        <p>This address may have changed. Search tools with Ctrl / ⌘ K or return home.</p><a href="/">Back to Shopes →</a>
      </section></main>
      <SiteFooter />
    </>
  );
}
