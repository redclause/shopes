"use client";
import {useState} from "react";
import {terms} from "../lib/product-research";
import {SaveObservation} from "./History";
import {buildRecommendations} from "../lib/product-intelligence";
import { scoreProduct, type ProductData } from "../lib/product-intelligence";
import { csvText, gap, listingPrice } from "../lib/product-page";
import s from "./Analysis.module.css";
export function download(name: string, rows: (string | number)[][]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\ufeff", csvText(rows)], { type: "text/csv;charset=utf-8" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1500);
}
export function Comparison({
  product,
  competitors,
  checked,
}: {
  product: ProductData;
  competitors: ProductData[];
  checked: string;
}) {
  const [failedImage,hide]=useState("")
  const showPhoto=product.photo&&failedImage!==product.photo&&/^https:\/\/(cdn\.shopify\.com|i\.etsystatic\.com|m\.media-amazon\.com|i\.ebayimg\.com)\//i.test(product.photo)
  const pages = [product, ...competitors.filter((p) => !p.error)],
    failed = competitors.filter((p) => p.error);
  const ownWords=new Set<string>(([product.title,product.description].join(" ")).normalize("NFKC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu)||[]);
  const fields: [string, (p: ProductData) => string | number | undefined][] = [
    ["Listing", (p) => p.title],
    ["Brand", (p) => p.brand],
    ["GTIN", (p) => p.gtin],
    ["SKU", (p) => p.sku],
    [
      "Price",
      (p) =>
        listingPrice(p),
    ],
    [
      "Price vs yours",
      (p) => {
        const delta = gap(product, p);
        return p === product || delta === null
          ? undefined
          : (delta > 0 ? "+" : "") + delta + "%";
      },
    ],
    ["Original price", p=>p.originalPrice&&p.currency?p.currency+" "+p.originalPrice:undefined],
    ["Discount", p=>p.originalPrice&&p.price?Math.round((1-p.price/p.originalPrice)*1000)/10+"%":undefined],
    ["Page keywords", p=>terms(p).join(", ")||undefined],
    ["Terms missing from yours",p=>p===product?undefined:terms(p).filter(w=>!ownWords.has(w)).join(", ")||undefined],
    ["Product images in markup",p=>p.imageCount||undefined],["SEO title",p=>p.seoTitle],["Meta description",p=>p.metaDescription],["Platform",p=>p.platform],["Product ID",p=>p.id],["Color",p=>p.color],["Size",p=>p.size],
    ["Description",p=>p.description?.slice(0,240)],
    ["Availability", (p) => p.availability],
    ["Rating", (p) => p.rating],
    ["Reviews / ratings", (p) => p.reviewCount],
    ["Product schema", (p) => (p.productSchema ? "Found" : "Not detected")],
    ["Canonical", (p) => (p.canonical ? "Found" : "Not detected")],
    [
      "Images with alt",
      (p) =>
        p.imageCount ? p.imagesWithAlt + " / " + p.imageCount : undefined,
    ],
    ["Description length", (p) => p.description?.length],
    ["Page score", (p) => scoreProduct(p).overall + " / 100"],
  ];
  const rows = fields.filter(([,get])=>pages.some(p=>get(p)!=null&&get(p)!=="")).map(([label, get]) => [
    label,
    ...pages.map((p) => get(p) ?? "—"),
  ]);
  const hosts = Array.from(
    new Set(pages.map((p) => new URL(p.url!).hostname.replace(/^www\./, ""))),
  ).slice(0, 5);
  const rival = pages.slice(1);
  const insights = [
    !product.productSchema &&
      rival.some((p) => p.productSchema) &&
      "Add Product structured data to your listing.",
    !product.availability &&
      rival.some((p) => p.availability) &&
      "Include current availability in your offer.",
    !product.currency &&
      rival.some((p) => p.currency) &&
      "Include the currency in your offer.",
    !product.canonical &&
      rival.some((p) => p.canonical) &&
      "Check your canonical URL.",
  ].filter(Boolean);
  return (
    <section className={s.box}>
      <div className={s.bar}>
        <h2>
          {competitors.length ? "Competitor comparison" : "Listing details"}
        </h2>
        <SaveObservation key={checked} kind="product" host={hosts[0]} data={{title:product.title||"",url:new URL(product.url!).origin+new URL(product.url!).pathname,price:product.price??null,currency:product.currency||"",availability:product.availability||"",issues:buildRecommendations(product).length,score:scoreProduct(product).overall}}/>
        <button
          onClick={() =>
            download("listings", [
              ["Checked", checked],
              ["Source", ...pages.map((p) => p.url!)],
              ...rows,
            ])
          }
        >
          Export CSV
        </button>
        <a
          href={
            "/backlink-maker#domains=" + encodeURIComponent(hosts.join(","))
          }
        >
          Check referring pages →
        </a>
      </div>
      <p>
        {new Date(checked).toLocaleString()} · Original HTML before edits. {pages.length>1?"A dash means unknown or not applicable. ":""} Keywords are extracted from page titles and descriptions. Discounts require an explicit previous price.
      </p>
      {failed.map((p, i) => (
        <p role="alert" key={i}>
          {p.url} · {p.error}
        </p>
      ))}
      {!!insights.length && (
        <ul>
          {insights.map((v, i) => (
            <li key={i}>{v}</li>
          ))}
        </ul>
      )}
      {pages.length===1?<div className="listingProfile">
        {showPhoto&&<img src={product.photo} width={216} height={272} alt={product.title||"Product"} referrerPolicy="no-referrer" loading="lazy" onError={()=>hide(product.photo!)}/>}
        <div><small>{[product.brand,product.platform,hosts[0]].filter(Boolean).join(" · ")}</small>
        <h2><a href={product.url} target="_blank" rel="noreferrer">{product.title||"Open listing"} ↗</a></h2>
        <div className="listingValue">{listingPrice(product)} {product.availability&&<span>{product.availability.replace(/([a-z])([A-Z])/g,"$1 $2")}</span>}</div>
        <dl>{rows.filter(([label])=>!["Listing","Brand","Price","Availability","Platform"].includes(String(label))).map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
        <a href="/product-intelligence#compare">Compare listings →</a></div>
      </div>:<div className={s.scroll}>
        <table>
          <thead>
            <tr>
              <th>Metric</th>
              {pages.map((p, i) => (
                <th key={i}>
                  <a target="_blank" rel="noreferrer" href={p.url}>
                    {i ? "Competitor " + i : pages.length>1?"Your listing":"Product page"} ↗
                  </a>
                  <div>{new URL(p.url!).hostname}</div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map(([label, ...values]) => (
              <tr key={label}>
                <th scope="row">{label}</th>
                {values.map((v, i) => (
                  <td key={i}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>}
      {pages.map((p,index)=>p.offers?.length?<details key={index} open={pages.length===1&&p.offers.length<=6}>
        <summary>{pages.length>1?(index?"Competitor "+index:"Your listing")+" · ":""}Offers ({p.offerCount})</summary>
        <div className={s.scroll}><table><thead><tr><th>Variant / offer</th><th>Price</th><th>Availability</th>{p.offers.some(o=>o.sku)&&<th>SKU</th>}</tr></thead>
        <tbody>{p.offers.map((o,i)=><tr key={i}><th scope="row">{o.name}</th><td>{listingPrice(o)||"—"}</td><td>{o.availability?.replace(/([a-z])([A-Z])/g,"$1 $2")||"—"}</td>{p.offers!.some(x=>x.sku)&&<td>{o.sku||"—"}</td>}</tr>)}</tbody></table></div>
        {p.offerCount!>p.offers.length&&<small>Showing the first {p.offers.length} offers.</small>}
      </details>:null)}
      {rival.length > 0 && (
        <p>
          Price gaps use your price as the baseline. Currency must match.
          Different GTINs are excluded. Confirm variants when identifiers are
          missing.
        </p>
      )}
    </section>
  );
}
