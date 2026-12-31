import StoreScan from "../../components/StoreScan";
import MetaCatalog from "../../components/MetaCatalog";
import { metaConfig, metaCookie, flowCookie } from "../../lib/meta-session";
import type { Metadata } from "next";
import { auth, signOut } from "../../../auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { cookies } from "next/headers";
import { getLocale, LOCALE_STORAGE_KEY } from "../../lib/i18n/languages";
import { translate } from "../../lib/i18n/messages";
import { ArrowUpRight, FileSearch, Link2, Search, Boxes } from "lucide-react";
import Workspace from "./Workspace";
import styles from "./page.module.css";
import { QueryReport } from "../../components/Reports";
import WorkspaceProjects from "./WorkspaceProjects";
import UserMenu from "../../components/UserMenu";
export const metadata: Metadata = {
  title: "Dashboard",
  description: "Private Shopes account dashboard.",
  robots: { index: false, follow: false },
};

export default async function DashboardPage() {
  const cookieStore = await cookies();
  const locale = getLocale(cookieStore.get(LOCALE_STORAGE_KEY)?.value);
  const t = (key: Parameters<typeof translate>[1]) => translate(locale, key);
  const session = await auth();

  if (!session?.user) {
    redirect("/login?callbackUrl=%2Fdashboard");
  }

  const user = session.user;
  const displayName =
    user.name?.trim() || user.email?.split("@")[0] || "Shopes user";
  async function signOutAction() {
    "use server";
    const jar = await cookies();
    jar.delete(metaCookie);
    jar.delete(flowCookie);
    await signOut({ redirectTo: "/" });
  }

  const tools = [
    [
      "/keyword-research",
      t("keywordResearch"),
      "Find search terms for your products.",
      Search,
    ],
    ["/audit", "Site audit", "Inspect a single page in detail.", FileSearch],
    [
      "/product-intelligence",
      "Product intelligence",
      "Review product listings and offers.",
      Boxes,
    ],
    [
      "/backlink-maker",
      "Backlink Maker",
      "Organize your link opportunities.",
      Link2,
    ],
  ] as const;
  return (
    <Workspace
      home={t("home")}
      menu={
        <UserMenu
          name={displayName}
          email={user.email || ""}
          image={user.image}
          signOutAction={signOutAction}
        />
      }
      search={<QueryReport dashboard />}
      projects={<WorkspaceProjects />}
      meta={metaConfig() ? <MetaCatalog /> : null}
    >
      <StoreScan metaEnabled={Boolean(metaConfig())} />
      <div className={styles.toolsTitle}>
        <h2>Store tools</h2>
        <Link href="/blog">
          {t("blog")} <ArrowUpRight size={15} />
        </Link>
      </div>
      <div className={styles.tools}>
        {tools.map(([href, name, description, Icon]) => (
          <Link key={href} href={href}>
            <span>
              <Icon size={21} />
            </span>
            <ArrowUpRight size={18} />
            <strong>{name}</strong>
            <p>{description}</p>
          </Link>
        ))}
      </div>
    </Workspace>
  );
}
