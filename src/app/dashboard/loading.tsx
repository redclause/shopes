import { SiteHeader } from "../../components/SiteChrome";
export default function DashboardLoading() {
  return (
    <>
      <SiteHeader active="/dashboard" menu={<span />} />
      <main className="work" role="status" aria-busy="true">
        Loading dashboard…
      </main>
    </>
  );
}
