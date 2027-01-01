import StoreScan from "../../components/StoreScan";
import AccountProjects from "../../components/AccountProjects";
import MetaCatalog from "../../components/MetaCatalog";
import { metaConfig, metaCookie, flowCookie } from "../../lib/meta-session";
import type { Metadata } from "next";
import { auth, signOut } from "../../../auth";
import { redirect } from "next/navigation";

import { cookies } from "next/headers";
import { getLocale, LOCALE_STORAGE_KEY } from "../../lib/i18n/languages";
import { translate } from "../../lib/i18n/messages";
import Workspace from "./Workspace";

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

  return (
    <Workspace account={<><h2>{displayName}</h2><p>{user.email}</p><form action={signOutAction}><button>Sign out</button></form></> }
      keywords={t("keywordResearch")}
      menu={
        <UserMenu
          name={displayName}
          email={user.email || ""}
          image={user.image}
          signOutAction={signOutAction}
        />
      }
      search={<QueryReport dashboard />}
      projects={<><AccountProjects/><details><summary>On this device</summary><WorkspaceProjects /></details></>}
      meta={metaConfig() ? <MetaCatalog /> : null}
    >
      <StoreScan metaEnabled={Boolean(metaConfig())} />
    </Workspace>
  );
}
