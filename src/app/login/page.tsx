import { metaConfig } from "../../lib/meta-session";
import type { Metadata } from "next";
import Link from "next/link";
import { translate } from "../../lib/i18n/messages";
import { signIn } from "../../../auth";
import GoogleOneTapButton from "../components/GoogleOneTapButton";
import ScanArt from "../../components/ScanArt";
import styles from "./login.module.css";
export const metadata: Metadata = {
  title: "Sign In",
  description: "Sign in securely to your Shopes account.",
  robots: { index: false, follow: false },
};


type LoginPageProps = {
  searchParams: Promise<{ callbackUrl?: string | string[] }>;
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const t = (key: Parameters<typeof translate>[1]) => translate("en", key);
  const params = await searchParams;
  const requested = params.callbackUrl;
  const callbackUrl =
    typeof requested === "string" &&
    requested.startsWith("/") &&
    !requested.startsWith("//") &&
    !requested.startsWith("/\\")
      ? requested
      : "/dashboard";

  const facebook = Boolean(metaConfig());
  async function signInWithFacebook() {
    "use server";
    await signIn("facebook", { redirectTo: callbackUrl });
  }

  async function signInWithGoogle() {
    "use server";
    await signIn("google", { redirectTo: callbackUrl });
  }

  return (
    <main className={styles.shell}>
      <section className={styles.card}>
        <div className={styles.art} aria-hidden="true"><ScanArt /></div>
        <div className={styles.content}>
          <Link href="/" className={styles.brand} aria-label="Shopes home">
            <svg width="36" height="36" viewBox="0 0 40 40" aria-hidden="true">
              <rect width="40" height="40" rx="12" fill="#342455" />
              <path
                d="M30 9H16a7 7 0 0 0-7 7h14zM10 31h14a7 7 0 0 0 7-7H17z"
                fill="#dcff83"
              />
              <path d="M9 18h16l6 4H15z" fill="#c2a7ff" />
            </svg>
            shopes
          </Link>
          <h1>{t("signIn")}</h1>
          <div className={styles.providers}>
            {facebook && (
              <form action={signInWithFacebook}>
                <button type="submit" className={styles.facebook}>
                  <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24">
                    <circle cx="12" cy="12" r="12" fill="#0866ff"/>
                    <path fill="white" d="M13.8 24v-9h3l.45-3.5H13.8V9.25c0-1 .29-1.7 1.75-1.7h1.85V4.43a23 23 0 0 0-2.7-.15c-2.7 0-4.54 1.64-4.54 4.65v2.57H7.1V15h3.06v9Z"/>
                  </svg>
                  Continue with Facebook
                </button>
              </form>
            )}
            <GoogleOneTapButton className={styles.google} label="Continue with Google" redirectTo={callbackUrl} />
            <form action={signInWithGoogle} className={styles.fallback}>
              <button type="submit">Use standard Google sign-in</button>
            </form>
          </div>
          <footer><Link href="/privacy">Privacy</Link><Link href="/terms">Terms</Link></footer>
        </div>
      </section>
    </main>
  );
}
