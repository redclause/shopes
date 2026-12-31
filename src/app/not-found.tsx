import { SiteHeader, SiteFooter } from "../components/SiteChrome";
export default function NotFound() {
  return (
    <>
      <SiteHeader active="" />
      <main className="work">
        <h1>Page not found</h1>
        <a href="/">Back to Shopes →</a>
      </main>
      <SiteFooter />
    </>
  );
}
