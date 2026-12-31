# Facebook sign-in and Meta catalogs

This feature is off by default. Use an isolated HTTPS Shopes Next.js environment for testing. The standalone catalog probe is not a login server. Keep the Google Ads review site and the production rollout separate.

## Setup

1. Set the site's canonical HTTPS AUTH_URL and an independent AUTH_SECRET. Preserve the external Host header through the proxy. Keep the existing Google client configuration.
2. Add META_APP_ID and store META_APP_SECRET as a server secret. Set SHOPES_META_ENABLED=true only on that environment. Set META_LOGIN_CONFIG_ID for both Facebook Business Login and the dashboard connection. Without it, only apps that support profile-only login can use the Facebook sign-in fallback. The Shopes Catalog Login configuration uses public_profile and catalog_management. The latter allows writes at Meta, but the scanner only uses read requests. It does not request business_management. Confirm that the app and test account have the required access. The catalog system user token is never used for shopper sign-in.
3. Allow both exact HTTPS redirect URLs on the test origin in Meta. Sign-in uses `/api/auth/callback/facebook` and the optional dashboard connection uses `/api/meta`. Exclude OAuth callback query strings and cookies from logs. Do not expose unreviewed permissions to public traffic.
4. Check the privacy policy, data deletion instructions and applicable Meta app review requirements before enabling other businesses.

## Check both paths

- Use Continue with Facebook on an account with no catalog. Check the permission prompt. If Meta returns a valid profile without catalog access, confirm the dashboard still opens. Google sign-in must remain available independently. Repeat with an existing grant and check that discovered catalogs appear. No separate Facebook sign-in should be needed when the user has granted permissions.
- Sign in with Google or Facebook, expand Facebook & Instagram and choose Connect a catalog. Decline once and confirm the Google session survives. Approve and confirm the Google identity remains unchanged. No email matching or account merge occurs.
- Automatic discovery first checks granted permissions. Catalog-only accounts use assigned catalogs where supported. If listing is unavailable, use Find a catalog by ID, verify the returned name, then scan. No site token is used as a fallback. If business_management was already granted, the picker also checks up to three portfolios automatically and provides manual selection for the rest. Select the test catalog and scan. The original test feed contains 10 SKUs, 7 in stock and 3 out of stock. Prices are shown as supplied by Meta. This is a catalog read, not proof of Facebook or Instagram publication.
- Disconnect, sign out and switch users. A new sign-in cannot use a previous sign-in's connection. The encrypted HTTP-only cookie expires within one hour. Disconnect deletes local connection cookies and does not revoke the grant at Meta.
- Run `node --test tests/meta*.test.mjs tests/channel-listings.test.mjs` with Node 24 and installed project dependencies. No live access token is needed.

## Local integration checks

Run `node tests/integration/meta-login.mjs` after a Next.js build in an isolated checkout with no production environment files. The test launches a loopback-only server with a temporary session secret, intercepts Meta requests with synthetic responses, and closes the server afterward. It exercises Facebook sign-in, access checks, ten products, disconnect, a simulated existing Google session, wrong-origin protection, state mismatch and callback replay. It cannot validate Meta approval or actual consent.

## Meta review checklist

Record the login and optional connection flows with an app-role account. Show the selected catalog name before reading products. Demonstrate search, availability, flagged listings, export, disconnect and an empty or inaccessible catalog. Avoid capturing secrets or personal details. Keep the feature off for other users until live tests and the required reviews are complete.

Suggested permission explanation for review after verification

> Shopes helps merchants inspect their own Facebook and Instagram product catalog. We use catalog_management to read the catalog name and product count and to retrieve retailer IDs, titles, displayed prices and availability after the merchant selects a catalog. A merchant can check missing fields, filter by stock status and download a CSV in the browser. We do not create, edit or delete products, manage ads or publish listings. The merchant can disconnect the catalog from the dashboard.
