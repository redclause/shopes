import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Shopes handles information when you use the Shopes website and Backlink Maker."
};

const section: React.CSSProperties = { marginTop: 28 };
const paragraph: React.CSSProperties = { color: "#F4F7FB", lineHeight: 1.85 };
const heading: React.CSSProperties = { fontSize: 19, marginBottom: 8, color: "#FFFFFF" };

export default function PrivacyPage() {
  return <main style={{ maxWidth: 820, margin: "0 auto", padding: "48px 24px 72px", color: "#FFFFFF", background: "#000000", minHeight: "100vh" }}>
    <Link href="/" style={{ color: "#49DDF5", fontWeight: 700 }}>← Back to Shopes</Link>
    <p style={{ marginTop: 32, color: "#49DDF5", fontWeight: 800, letterSpacing: ".12em", fontSize: 11 }}>LEGAL</p>
    <h1 style={{ fontSize: "clamp(34px, 5vw, 48px)", letterSpacing: "-.05em", margin: "10px 0" }}>Privacy Policy</h1>
    <p style={paragraph}>Last updated: December 30, 2026</p>
    <p style={paragraph}>This policy explains how Shopes (“Shopes,” “we,” or “our”) handles information when you visit Shopes or use its SEO tools, including the Backlink Maker. Keep in mind that specific features may process different information as described below.</p>
    <section style={section}><h2 style={heading}>Information you provide</h2><p style={paragraph}>When you sign in or use a tool, we may process account information supplied by your authentication provider, URLs and project details you enter, search or analysis inputs, and feedback or support messages you choose to send. Please do not enter passwords, payment-card details, or other sensitive information into tool fields.</p></section>
    <section style={section}>
      <h2 style={heading}>Optional Google connections</h2>
      <p style={paragraph}>When you sign in with Google, Shopes uses your profile information, including your name, email and profile picture when available, to identify your account and show your signed-in session. Search Console and Google Ads require separate permission.</p>
      <p style={paragraph}>When you connect Search Console, your browser requests your accessible properties and search performance data directly from Google. Shopes displays queries, clicks, impressions, click-through rates and average positions for the property and dates you select.</p>
      <p style={paragraph}>When available, Google Ads campaign planning requests the Google Ads management permission. For each search, your browser sends a temporary access token, account IDs, targeting, phrases and optional landing page to the Shopes server. It forwards those details to Google Ads to check the account type and currency and request campaign keyword ideas and estimates. This feature does not edit campaigns, bids or budgets.</p>
      <p style={paragraph}>These two reporting tools keep access tokens and results in memory for the current view. They do not save them to our database, sell them or share them with other users. Clear the connection in the tool to remove the local session. To revoke ongoing permissions, visit <a href="https://myaccount.google.com/connections">Google Account connections</a>.</p>
    </section>
    <section style={section}>
      <h2 style={heading}>Facebook sign-in and optional Meta catalogs</h2>
      <p style={paragraph}>Where enabled, Facebook sign-in uses your Facebook ID and name. Facebook Business Login may request catalog management permission at sign-in. Choose Google to sign in without this permission. If you grant catalog access, Shopes checks for accessible catalogs after Facebook sign-in. You can also connect a catalog from the dashboard after signing in with Facebook or Google. Shopes uses catalog permission to list catalogs and read product IDs, titles, prices and availability for a scan. Existing business permissions may also be used to list portfolios. Shopes does not edit products or run ads through this connection.</p>
      <p style={paragraph}>An encrypted, HTTP-only cookie holds the connection for up to one hour, tied to your Shopes sign-in. Scan results are displayed in the current view. Disconnect Meta clears this connection on this device. Remove Shopes in Meta Business Integrations to withdraw permission at Meta.</p>
    </section>
    <section style={section}><h2 style={heading}>Backlink Maker and browser storage</h2><p style={paragraph}>The current Backlink Maker stores submission-tracker records in your browser’s local storage on the device and browser where you created them. Those records are not, by that storage alone, synced to a Shopes server or available on your other devices. Clearing browser site data may delete them. URLs submitted to the verification or policy-check tools are sent to Shopes servers so the requested public-page checks can be performed; those servers may then request the specified public web pages. Do not use the tool for URLs you are not authorized to check.</p></section>
    <section style={section}><h2 style={heading}>How information is used</h2><p style={paragraph}>Information may be used to provide and secure features, return requested analysis, prevent abuse, troubleshoot errors, maintain service reliability, and comply with legal obligations. We do not treat a discovered form or attempted submission as a published backlink. The Backlink Maker is intended for relevant, permitted submissions and verification.</p></section>
    <section style={section}><h2 style={heading}>Third-party services and external websites</h2><p style={paragraph}>Sign-in, hosting, deployment, and other operational features may rely on third-party providers. When you open an external website from Shopes, that site operates under its own privacy policy and terms. Shopes does not control third-party websites or their data practices.</p></section>
    <section style={section}><h2 style={heading}>Retention and security</h2><p style={paragraph}>Browser-local records remain in your browser until you remove them or clear site data. Operational logs and other data, where generated by the service or its providers, may be retained for as long as reasonably necessary for security, troubleshooting, and service operation. We use reasonable safeguards, but no online service or storage method can be guaranteed to be completely secure.</p></section>
    <section style={section}><h2 style={heading}>Your choices and privacy requests</h2><p style={paragraph}>You can manage browser-local records through your browser’s site-data settings. You may also stop using a feature or close your account session. For privacy questions or requests, use the contact or support method made available on the Shopes website. Applicable rights depend on your location and circumstances.</p></section>
    <section style={section}><h2 style={heading}>Children and policy changes</h2><p style={paragraph}>Shopes is not intended for children who are below the minimum age required to use the service in their jurisdiction. We may update this policy as the product changes; the date at the top indicates the latest revision.</p></section>
    <p style={{ ...paragraph, marginTop: 36 }}>This policy is general product information, not legal advice. Before relying on it as a compliance document, review it against Shopes’ actual data flows, providers, and applicable law.</p>
    <p style={{ marginTop: 28 }}><Link href="/terms" style={{ color: "#27865c", fontWeight: 700 }}>Terms of Service →</Link></p>
  </main>;
}
