if (
  process.env.SHOPES_LOCAL_TEST !== "1" ||
  process.env.AUTH_URL !== "https://shopes.example"
)
  throw Error("Local tests only");
globalThis.fetch = async (req, opts) => {
  const u = new URL(req.url || req);
  if (u.hostname !== "graph.facebook.com")
    throw Error("Unexpected upstream in local test");
  const reply = (data) => Response.json(data);
  if (u.pathname.endsWith("/oauth/access_token"))
    return reply({
      access_token:
        new URLSearchParams(opts?.body).get("code") === "profile-only"
          ? "SIMULATED_PRIVATE_PROFILE"
          : "SIMULATED_PRIVATE",
      token_type: "bearer",
      expires_in: 800,
    });
  if (u.pathname.endsWith("/me"))
    return reply({ id: "555", name: "Trial user" });
  if (u.pathname.endsWith("/me/permissions"))
    return reply({
      data:
        new Headers(opts?.headers).get("Authorization") ===
        "Bearer SIMULATED_PRIVATE_PROFILE"
          ? [{ permission: "public_profile", status: "granted" }]
          : [{ permission: "catalog_management", status: "granted" }],
    });
  if (u.pathname.endsWith("/me/assigned_product_catalogs"))
    return reply({ data: [{ id: "987", name: "Test" }] });
  if (u.pathname.endsWith("/987"))
    return reply({ id: "987", name: "Test", product_count: 10 });
  if (u.pathname.endsWith("/987/products"))
    return reply({
      data: Array.from({ length: 10 }, (_, i) => ({
        retailer_id: String(i + 1),
        name: "Test " + i,
        price: "$" + (i + 1),
        availability: i < 7 ? "in stock" : "out of stock",
      })),
    });
  return Response.json({ error: "not supported" }, { status: 400 });
};

const dnsMock = require("node:dns/promises");
dnsMock.resolve4 = async () => ["93.184.216.34"];
dnsMock.resolve6 = async () => [];
require("node:module").syncBuiltinESMExports();
const metaFetch=globalThis.fetch;
globalThis.fetch=async (req,opts)=>{
 const url=new URL(req.url||req);
 if(url.hostname!=="shopes-fixture.com")return metaFetch(req,opts);
 const body=url.pathname==="/review"?'<a href="https://brand.com/item" rel="ugc">Trial item</a>':'<script type="application/ld+json">{"@type":"Product","name":"Trial item","offers":{"price":"30","priceCurrency":"GEL"}}</script>';
 return new Response(body,{status:url.pathname==="/missing"?404:200,headers:{"content-type":"text/html"}});
};
