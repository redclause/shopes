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
- Facebook Marketplace, Meta Shops, TikTok Shop and other channel names label user-provided feeds. Optional account reads are limited to the merchant pilot below.

Run node --test tests/store-reports.test.mjs with Node 24. Before releasing, test consent and revocation with a real authorized property, compare the same dates with Search Console and verify public reads against the merchant's own store.

## Optional Google Ads campaign planner

Disabled by default. The dashboard and keyword workspace share the same opt-in planner. Search Console and sign-in scopes remain independent. Use only for planning the authorized advertiser's Google Search campaigns. Keep Ads estimates separate from organic performance. No scheduled requests, ad mutations, external SEO dataset or billing integration.

Before activation, verify the Google web client returned by /api/google-client-config belongs to the approved Cloud project. Configure https://www.googleapis.com/auth/adwords under Google Auth Platform → Data Access. Complete any required scope verification and confirm the intended campaign use with Google. Brand verification alone does not establish permission for additional scopes. Review the privacy page, verify request logs exclude sensitive headers and bodies and set SHOPES_ADS_PLANNER=true only in an authorized test environment. Leave unset to disable both UI and API.

With a consenting advertiser, connect Google Ads, enter the ten-digit advertiser ID and any required manager ID, select country and language and enter a product phrase or public HTTPS landing page. No Search Console property is required. Compare with Keyword Planner using the same targeting. Each search requests account currency and manager status, then at most 100 ideas from the first page of Google Ads API v26. The two calls count against API quotas. Google may withhold metrics or group close variants. Monthly estimates are not site traffic. Missing values show N/A. Clear the session and check that reconnecting is required. Never put OAuth tokens in logs, screenshots, issues or configuration files.

Offline tests use mocked responses. Run node --test tests/ads-plan.test.mjs. No Google credentials are needed for these tests.

## Inspecting reports

Dashboard and Keyword Research summarize only the loaded rows after filtering. The zero-click view requires positive impressions. The position view covers 4 through 20 inclusive. Select a live query to request up to 25 landing pages using its exact text, property and the loaded dates. Page data may be incomplete. CSV imports have no Google session and cannot request pages.

Backlink checker also accepts one public source URL and destination without a file. It uses the same signed-in HTML verification endpoint. Avoid private URL parameters.

Upload a channel catalog alone to review missing titles, unrecognized prices or currencies, zero prices and unknown stock. The parser also accepts SKU ID, Item ID, Product Title, Selling Price, Inventory Status, Available Quantity and Stock Quantity. These are export checks, not marketplace approval or direct account access.

## Private channel listing pilot

Disabled by default. Enable only on a private staging deployment for one merchant. Set SHOPES_CHANNEL_PILOT=true and SHOPES_CHANNEL_OWNER to the exact signed-in merchant email. Configure each provider separately using server secrets. Never put tokens in the browser, repository, screenshots or NEXT_PUBLIC variables.

- For Facebook Shops and Instagram Shopping, set META_CATALOG_ID and META_CATALOG_TOKEN for the merchant's authorized Meta product catalog. The Graph API v25.0 products edge reads retailer_id and name. Both selectors read that same catalog. This cannot establish which items are published on an individual surface. Personal Marketplace listings still need an export.
- For TikTok Shop, use an authorized seller application with product read access. Set TIKTOK_SHOP_APP_KEY, TIKTOK_SHOP_APP_SECRET, TIKTOK_SHOP_CIPHER and TIKTOK_SHOP_TOKEN. Search Products 202309 requests active listings and flattens seller_sku variants. Access tokens are provisioned and rotated by the operator. There is no self-service OAuth onboarding or refresh.
- In Product Intelligence, select the channel and use the Read button. Compare store SKUs with channel identifiers. Differences describe these two responses only. Live reads compare titles and coverage, while the separate export workflow also compares prices and stock. No order or customer data is requested.
- The server reads up to ten pages of 100 products and 5,000 variants per scan with a 20-second deadline. Missing or duplicate identifiers, upstream errors and over-limit responses fail the scan. Live results are held in page memory. Clear live data or leave the page to discard them.
- Before release, test authorized access, expiry and revocation against each merchant account, verify SKU samples and pagination, ensure infrastructure logging excludes credentials and query strings, and check that a second user cannot read data. Remove the pilot flag and revoke provider tokens to disable the integration. Do not enable for multiple tenants without per-merchant credentials and authorization.

API references
- https://developers.facebook.com/docs/marketing-api/reference/product-catalog/products/
- https://partner.tiktokshop.com/docv2/page/6503081a56e2bb0289dd6d7d
