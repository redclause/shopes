# Facebook sign-in and Meta catalogs

This feature is off by default. Use an isolated HTTPS Shopes Next.js environment for testing. The standalone catalog probe is not a login server. Keep the Google Ads review site and the production rollout separate.

## Setup

1. Set the site's canonical AUTH_URL and an independent AUTH_SECRET. Keep the existing Google client configuration.
2. Add META_APP_ID and store META_APP_SECRET as a server secret. Set SHOPES_META_ENABLED=true only on that environment. When using a Facebook Login for Business configuration, set META_LOGIN_CONFIG_ID for the user access token flow and configure public_profile, business_management and catalog_management. Confirm that the app and test account have the required access. The catalog system user token is never used for shopper sign-in.
3. Allow both exact HTTPS redirect URLs on the test origin in Meta. Sign-in uses `/api/auth/callback/facebook` and the optional dashboard connection uses `/api/meta`. Exclude OAuth callback query strings and cookies from logs. Do not expose unreviewed permissions to public traffic.
4. Check the privacy policy, data deletion instructions and applicable Meta app review requirements before enabling other businesses.

## Check both paths

- Use Continue with Facebook. Confirm the dashboard identifies Facebook and discovers business portfolios. No separate Facebook sign-in should be needed when the user has granted permissions.
- Use Google, then Check for Meta catalogs. Decline once and confirm the Google session survives. Approve and confirm the Google identity remains unchanged. No email matching or account merge occurs.
- Automatic discovery checks the first three portfolios. Select any other portfolio manually. Check owned and shared catalogs. Select the test catalog and scan. The original test feed contains 10 SKUs, 7 in stock and 3 out of stock. Prices are shown as supplied by Meta. This is a catalog read, not proof of Facebook or Instagram publication.
- Disconnect, sign out and switch users. A new sign-in cannot use a previous sign-in's connection. The encrypted HTTP-only cookie expires within one hour. Disconnect deletes local connection cookies and does not revoke the grant at Meta.
- Run `node --test tests/meta.test.mjs tests/channel-listings.test.mjs` with Node 24 and installed project dependencies. No live access token is needed.
