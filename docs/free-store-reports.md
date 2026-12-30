# Free store reports

Dashboard and Keyword Research use the existing runtime Google web client ID from /api/google-client-config. Enable Search Console API in that Google Cloud project, register each actual HTTPS JavaScript origin, and configure the Google consent screen for https://www.googleapis.com/auth/webmasters.readonly. Add test users during testing and complete any required Google verification before public rollout. Signing into Shopes alone does not grant this permission.

Connect Search Console opens Google consent and reads the first accessible property. Select another property or 7, 28 or 90 days to refresh automatically. Query contains filters at Google when Load queries is pressed. Filter loaded queries searches the returned rows locally. The date range ends three days ago (Pacific time). The API returns up to 25,000 top web queries. Google may withhold data. CTR is clicks divided by impressions. No market volume, CPC or competitor traffic is inferred.

The access token is kept in component memory. Clearing the session drops it locally. Leaving the view or reloading requires connecting again. To revoke consent use Google Account permissions. No background sync or database is used.

## Exports

Use English headers, UTF-8, at most 5 MB and 25,000 rows per file. Extract CSVs from ZIPs first. Files stay in browser memory. Clear prior results before sharing a screen.

- Keyword Research accepts Top queries, Clicks, Impressions, Position. The local brainstorming tool is collapsed separately.
- Backlink Maker accepts Search Console Links exports with Linking page or Source URL, optional Target URL, Last crawled or Discovered. Supply an exact destination if absent. Verify sends that source and target to the existing authenticated checker. Only fetched HTML can be checked. Google samples cannot establish a complete backlink history.
- Product Intelligence compares two exports or one public store and an export. Use SKU, title, price, currency, availability. Supply the same ID scheme on both sides. Flat JSON arrays, CSV, TSV and RSS/Atom feeds are supported. For channel-specific spreadsheets, export to CSV and normalize headers. Use one row per SKU. Unknown data is flagged. Differences in export coverage are not proof of missing inventory.
- Public reads are browser requests to the Shopify Storefront API (myshopify.com) or WooCommerce Store API (simple products). Cross-origin policy, storefront permissions and market context may limit results. Maximum ten pages, 20 Shopify products per page with 15 variants or 50 WooCommerce products per page. Use exports for larger stores. No private credentials are accepted.
- Facebook Marketplace, Meta Shops, TikTok Shop and other channel names label user-provided feeds. Direct account integrations require separate approval and are not enabled.

Run node --test tests/store-reports.test.mjs with Node 24. Before releasing, test consent and revocation with a real authorized property, compare the same dates with Search Console and verify public reads against the merchant's own store.
