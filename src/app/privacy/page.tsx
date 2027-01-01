import {SiteHeader,SiteFooter} from "@/components/SiteChrome";
import Link from "next/link";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "How Shopes handles information when you use the Shopes website and Backlink Maker."
};

export default function PrivacyPage() {
  return <><SiteHeader active="/privacy"/><main className="legal"><h1>Privacy Policy</h1>
    <p>Last updated: January 1, 2027</p>
    <p>This policy explains how Shopes (“Shopes,” “we,” or “our”) handles information when you visit Shopes or use its SEO tools, including the Backlink Maker. Keep in mind that specific features may process different information as described below.</p>
    <section><h2>Information you provide</h2><p>When you sign in or use a tool, we may process account information supplied by your authentication provider, URLs and project details you enter, search or analysis inputs, and feedback or support messages you choose to send. Please do not enter passwords, payment-card details, or other sensitive information into tool fields.</p></section>
    <section>
      <h2>Optional Google connections</h2>
      <p>When you sign in with Google, Shopes uses your profile information, including your name, email and profile picture when available, to identify your account and show your signed-in session. Search Console and Google Ads require separate permission.</p>
      <p>When you connect Search Console, your browser requests your accessible properties and search performance data directly from Google. Shopes displays queries, clicks, impressions, click-through rates and average positions for the property and dates you select.</p>
      <p>When available, Google Ads campaign planning requests the Google Ads management permission. On connection, the Shopes server uses a temporary access token to list accessible advertisers, including accounts linked through a manager. For each search, your browser sends a temporary access token, account IDs, targeting, phrases and optional landing page to the Shopes server. It forwards those details to Google Ads to check the account type and currency and request campaign keyword ideas and estimates. This feature does not edit campaigns, bids or budgets.</p>
      <p>These tools use temporary tokens. We do not store those tokens or Ads results in the project database. Search Console results stay in the current view unless you choose to save a report. We do not sell Google data or share it with other users. Clear the connection in the tool to remove the local session. To revoke ongoing permissions, visit <a href="https://myaccount.google.com/connections">Google Account connections</a>.</p>
    </section>
    <section>
      <h2>Facebook sign-in and optional Meta catalogs</h2>
      <p>Where enabled, Facebook sign-in uses your Facebook ID and name. Facebook Business Login may request catalog management permission at sign-in. Choose Google to sign in without this permission. If you grant catalog access, Shopes checks for accessible catalogs after Facebook sign-in. You can also connect a catalog from the dashboard after signing in with Facebook or Google. Shopes uses catalog permission to list catalogs and read product IDs, titles, prices and availability for a scan. Existing business permissions may also be used to list portfolios. Shopes does not edit products or run ads through this connection.</p>
      <p>An encrypted, HTTP-only cookie holds the connection for up to one hour, tied to your Shopes sign-in. Scan results are displayed in the current view. Disconnect Meta clears this connection on this device. Remove Shopes in Meta Business Integrations to withdraw permission at Meta.</p>
    </section>
    <section><h2>Account projects and saved reports</h2><p>When you create an account project, we store its domain, name, market and language under a provider-specific account identifier. If you choose to save an audit, we store page URLs, metadata and check results. Saving a Search Console report stores the property, dates, selected country and up to 100 displayed queries with clicks, impressions and average positions. We use saved data to show your history and comparisons. The latest 20 reports per type remain until replaced or deleted. You can delete individual reports from History or remove the project and its reports from the dashboard. Local browser records remain separate. If you request a mobile performance check, your browser sends the public page URL to Google PageSpeed Insights.</p></section>
    <section><h2>Backlink Maker and browser storage</h2><p>The current Backlink Maker stores submission-tracker records in your browser’s local storage on the device and browser where you created them. Those records are not, by that storage alone, synced to a Shopes server or available on your other devices. Clearing browser site data may delete them. URLs submitted to the verification or policy-check tools are sent to Shopes servers so the requested public-page checks can be performed; those servers may then request the specified public web pages. Do not use the tool for URLs you are not authorized to check.</p></section>
    <section><h2>How information is used</h2><p>Information may be used to provide and secure features, return requested analysis, prevent abuse, troubleshoot errors, maintain service reliability, and comply with legal obligations. We do not treat a discovered form or attempted submission as a published backlink. The Backlink Maker is intended for relevant, permitted submissions and verification.</p></section>
    <section><h2>Third-party services and external websites</h2><p>Sign-in, hosting, deployment, and other operational features may rely on third-party providers. When you open an external website from Shopes, that site operates under its own privacy policy and terms. Shopes does not control third-party websites or their data practices.</p></section>
    <section><h2>Retention and security</h2><p>Browser-local records remain in your browser until you remove them or clear site data. Operational logs and other data, where generated by the service or its providers, may be retained for as long as reasonably necessary for security, troubleshooting, and service operation. We use reasonable safeguards, but no online service or storage method can be guaranteed to be completely secure.</p></section>
    <section><h2>Your choices and privacy requests</h2><p>You can manage browser-local records through your browser’s site-data settings. You may also stop using a feature or close your account session. For privacy questions or requests, use the contact or support method made available on the Shopes website. Applicable rights depend on your location and circumstances.</p></section>
    <section><h2>Children and policy changes</h2><p>Shopes is not intended for children who are below the minimum age required to use the service in their jurisdiction. We may update this policy as the product changes; the date at the top indicates the latest revision.</p></section>
    <p>This policy is general product information, not legal advice. Before relying on it as a compliance document, review it against Shopes’ actual data flows, providers, and applicable law.</p>
    <p><Link href="/terms">Terms of Service →</Link></p>
  </main><SiteFooter/></>;
}

