import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export default function NotFound() {
  return (
    <>
      <SiteHeader active="" />
      <main className="work"><section className="paper">
        <h1>Page not found</h1>
        <a href="/">Back to Shopes →</a>
      </section></main>
      <SiteFooter />
    </>
  );
}
