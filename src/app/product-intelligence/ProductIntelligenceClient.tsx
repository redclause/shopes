"use client";
import {listingPrice} from "../../lib/product-page";
import {listingSnapshot} from "../../lib/listing-snapshot";
import {exportCSV} from "../../components/DataTable";
import InfoTip from "../../components/InfoTip";
import { SiteHeader, SiteFooter } from "../../components/SiteChrome";

import {Research} from "../../components/Research";
import { Comparison } from "../../components/Comparison";
import { ChannelReport } from "../../components/Reports";


import { useMemo, useState,useEffect,useRef } from "react";
import {
  Box,ScanLine,FileCode2,Layers3,Image as Photo,Tag,ChartNoAxesCombined,RefreshCw,Download,Link2,X,ArrowRight, BarChart3, Check, ChevronRight, CircleAlert, Clipboard,
  FileUp, Globe2, LoaderCircle, Search, ShieldCheck, Sparkles, Target, TrendingUp
} from "lucide-react";
import {
  buildRecommendations, scoreProduct, sentimentSignals,
  type ProductData, type ProductRecommendation
} from "../../lib/product-intelligence";
import styles from "./page.module.css";
import UserMenu from "../../components/UserMenu";

type AnalysisResponse = {
  product: ProductData;
  competitors: ProductData[];
  checkedAt: string;
  limitations: string[];
};

function parseCsv(input: string): Record<string, unknown>[] {
  const text = input.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (char === '"' && quoted && text[i + 1] === '"') { cell += '"'; i += 1; }
    else if (char === '"') quoted = !quoted;
    else if (char === "," && !quoted) { row.push(cell); cell = ""; }
    else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      row.push(cell); cell = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else cell += char;
  }
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  if (rows.length < 2) throw new Error("The CSV needs a header row and at least one product row.");
  const headers = rows[0].map((value) => value.trim().toLowerCase().replace(/[\s-]+/g, "_"));
  return rows.slice(1).map((values) => Object.fromEntries(headers.map((header, index) => [header, values[index]?.trim() || ""])));
}

function normalizeRecord(value: Record<string, unknown>, index: number): ProductData {
  const get = (...keys: string[]) => {
    for (const key of keys) {
      const found = value[key] ?? value[key.toLowerCase()] ?? value[key.replace(/_/g, " ")];
      if (found !== undefined && found !== null && String(found).trim() !== "") return found;
    }
    return undefined;
  };
  const number = (...keys: string[]) => {
    const raw = get(...keys);
    if (raw === undefined) return undefined;
    const parsed = Number(String(raw).replace(/[^0-9.,-]/g, "").replace(/,(?=\d{3}(?:\D|$))/g, "").replace(",", "."));
    return Number.isFinite(parsed) ? parsed : undefined;
  };
  const imageRaw = get("images", "image_urls", "image", "image_url");
  const images = typeof imageRaw === "string" ? imageRaw.split(/[|;\n]/).filter(Boolean).length : Array.isArray(imageRaw) ? imageRaw.length : 0;
  const reviews = get("review_text", "reviews", "customer_reviews");
  const product: ProductData = {
    id: String(index),
    url: String(get("url", "product_url", "link") || ""),
    title: String(get("title", "name", "product_name", "product_title") || ""),
    description: String(get("description", "product_description", "body_html", "details") || ""),
    price: number("price", "current_price", "sale_price"),
    currency: String(get("currency", "price_currency") || ""),
    brand: String(get("brand", "vendor", "manufacturer") || ""),
    category: String(get("category", "product_type", "type") || ""),
    imageCount: number("image_count") ?? images,
    imagesWithAlt: number("images_with_alt", "image_alt_count") ?? 0,
    canonical: String(get("canonical", "canonical_url") || ""),
    productSchema: String(get("product_schema", "schema_present") || "").toLowerCase() === "true",
    availability: String(get("availability", "stock_status", "inventory") || ""),
    reviewCount: number("review_count", "reviews_count", "rating_count"),
    rating: number("rating", "average_rating", "rating_value"),
    reviewText: typeof reviews === "string" ? reviews : Array.isArray(reviews) ? reviews.join(" ") : "",
    source: "catalog",
  };
  return product;
}

function formatPrice(product: ProductData): string {
  if(product.priceRange)return listingPrice(product)!;
  if (typeof product.price !== "number" || !Number.isFinite(product.price)) return "Not detected";
  return (product.currency ? product.currency + " " : "") + product.price.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

function priorityClass(priority: ProductRecommendation["priority"]): string {
  return priority === "Critical" ? styles.critical : priority === "Recommended" ? styles.recommended : styles.optional;
}

export default function ProductIntelligenceClient({ userName, userEmail, userImage, signOutAction }: { userName: string; userEmail: string; userImage?: string | null; signOutAction: () => Promise<void> }) {
  const [url, setUrl] = useState("");
  const [saved, setSaved]=useState(false)
  const [page,setPage]=useState(0)
  const [query,filter]=useState("")
  const picker=useRef<HTMLInputElement>(null)
  const task=useRef<AbortController|null>(null)
  const cache=useRef<{url:string,time:number,data:AnalysisResponse}|null>(null)
  useEffect(()=>()=>task.current?.abort(),[])
  const host=useMemo(()=>{try{const u=new URL(url.includes("://")?url:"https://"+url);return /^https?:$/.test(u.protocol)?u.hostname.replace(/^www\./,""):""}catch{return ""}},[url])

  const [source,setSource]=useState(0);
 useEffect(()=>{function navigate(){setSource(location.hash==="#compare"?1:location.hash==="#catalog"?2:location.hash==="#discovery"?3:location.hash==="#sync"?4:0)}navigate();window.addEventListener("hashchange",navigate);return()=>window.removeEventListener("hashchange",navigate)},[])
  const [result, setResult] = useState<AnalysisResponse | null>(null);
  const [catalog, setCatalog] = useState<ProductData[]>([]);
  const [selectedCatalogIndex, setSelectedCatalogIndex] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [editedTitle, setEditedTitle] = useState("");
  const [editedDescription, setEditedDescription] = useState("");
  const [copied, setCopied] = useState("");

  useEffect(()=>{setEditedTitle("");setEditedDescription("");setError("");setCopied("")},[source]);
  const denied=source===0&&(/HTTP (403|429|401)\b/.test(error)||error==="Access screen")
  const matches=useMemo(()=>catalog.map((item,index)=>({item,index})).filter(({item})=>[item.title,item.url,item.brand].join(" ").toLowerCase().includes(query.toLowerCase().trim())),[catalog,query])
  const selectedCatalogProduct = catalog[selectedCatalogIndex];
  const baseProduct = source===2?selectedCatalogProduct:source===0?result?.product:undefined;
  const activeProduct = useMemo(() => baseProduct ? ({
    ...baseProduct,
    title: editedTitle || baseProduct.title,
    description: editedDescription || baseProduct.description,
  }) : null, [baseProduct, editedTitle, editedDescription]);
  const score = useMemo(() => activeProduct ? scoreProduct(activeProduct) : null, [activeProduct]);
  const recommendations = useMemo(() => activeProduct ? buildRecommendations(activeProduct) : [], [activeProduct]);
  const sentiment = activeProduct?.reviewText ? sentimentSignals(activeProduct.reviewText) : null;

  async function loadSnapshot(file?:File){
    if(!file||loading)return
    setLoading(true);setError("");setResult(null);setSaved(true)
    setEditedDescription("");setEditedTitle("");setCopied("")
    try{
      if(file.size>5242880)throw Error("Choose an HTML file up to 5 MB.")
      const product=listingSnapshot(await file.text())
      setResult({product,competitors:[],checkedAt:new Date().toISOString(),limitations:["Saved copy only. Live price, availability and page status were not verified."]})
    }catch(e){setError(e instanceof Error?e.message:"Unable to read the saved page.")}
    finally{setLoading(false)}
  }
  async function runAnalysis(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if(loading||!url.trim())return
    setSaved(false)
    const job=new AbortController();task.current=job
    const timeout=setTimeout(()=>job.abort(),35000)
    setLoading(true);
    setError("");
    setResult(null);

    setEditedTitle("");
    setEditedDescription("");
    setCopied("");
    try {
      if(cache.current?.url===url.trim()&&Date.now()-cache.current.time<120000){
        setResult(cache.current.data);return
      }
      const response = await fetch("/api/product-intelligence", {
        method: "POST",signal:job.signal,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), competitors: [] }),
      });
      const payload = await response.json() as AnalysisResponse & { error?: string };
      if (!response.ok) throw new Error(payload.error || "The product analysis could not be completed.");
      if(!payload.product.productSchema&&/^(access denied|forbidden|just a moment|attention required|robot check|captcha|403\b)/i.test(payload.product.title||""))throw Error("Access screen")
      cache.current={url:url.trim(),time:Date.now(),data:payload}
      setResult(payload);
    } catch (caught) {
      setError(job.signal.aborted?"Request stopped. Try a saved page or run the audit again.":caught instanceof Error ? caught.message : "The product analysis could not be completed.");
    } finally {
      clearTimeout(timeout);task.current=null;setLoading(false);
    }
  }

  async function importCatalog(file?: File) {
    if (!file) return;setPage(0);filter("");
    setError("");
    setResult(null);
    setEditedTitle("");
    setEditedDescription("");
    try {
      if (file.size > 5 * 1024 * 1024) throw new Error("Choose a catalog file smaller than 5 MB.");
      const text = await file.text();
      let records: Record<string, unknown>[];
      if (file.name.toLowerCase().endsWith(".json")) {
        const parsed = JSON.parse(text) as unknown;
        if (Array.isArray(parsed)) records = parsed as Record<string, unknown>[];
        else if (parsed && typeof parsed === "object" && Array.isArray((parsed as { products?: unknown }).products)) records = (parsed as { products: Record<string, unknown>[] }).products;
        else if (parsed && typeof parsed === "object") records = [parsed as Record<string, unknown>];
        else throw new Error("The JSON file must contain a product object or an array of products.");
      } else {
        records = parseCsv(text);
      }
      const products = records.filter((record) => record && typeof record === "object").map(normalizeRecord).filter((product) => product.title || product.url);
      if (!products.length) throw new Error("No products with a title or URL were found. Check your catalog columns.");
      setCatalog(products.slice(0, 1000));
      setSelectedCatalogIndex(0);
      setUrl("");
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The catalog could not be imported.");
    }
  }

  async function copyDraft(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
    } catch {
      setError("Clipboard access was blocked. Select the draft text and copy it manually.");
    }
  }

  function applyDraft(recommendation: ProductRecommendation) {
    if (!recommendation.draft) return;
    if (recommendation.target === "title") setEditedTitle(recommendation.draft);
    if (recommendation.target === "description") setEditedDescription(recommendation.draft);
  }

  return (
    <><SiteHeader active="/product-intelligence" menu={<UserMenu name={userName} email={userEmail} image={userImage} signOutAction={signOutAction} />}/><main className={"work "+styles.studio}>
<div className={styles.heading}><span><Box size={22}/></span><h1>Product Intelligence</h1><a href="/dashboard#meta"><Layers3 size={15}/> Meta catalog <ArrowRight size={14}/></a></div>
<nav className={"tool-tabs "+styles.tools} aria-label="Product source">
  {[0,1,3,4,2].map(i=>{const Icon=[ScanLine,ChartNoAxesCombined,FileUp,Search,RefreshCw][i];return <button key={i} aria-pressed={source===i} disabled={loading} onClick={()=>{location.hash=["product","compare","catalog","discovery","sync"][i];setSource(i)}}><Icon size={15}/>{["Product URL","Competitor Analysis","Import catalog","Product Discovery","Channel Sync Audit"][i]}</button>})}
</nav>
  <Research tab={source} own={url} items={catalog}/>
  {source===4&&<ChannelReport />}
  <div hidden={source!==0&&source!==2}>
  {source===0&&<section className={styles.launch}>
    <form onSubmit={runAnalysis}>
      <div className={styles.topline}><label htmlFor="product-url">Product page URL</label>{host&&<span key={host}><Globe2 size={13}/>{host}</span>}</div>
      <div className={styles.entry}><div className={styles.address}><Link2 size={18}/><input id="product-url" type="text" inputMode="url" maxLength={2048} autoComplete="off" spellCheck={false} disabled={loading} value={url} onChange={e=>{setUrl(e.target.value);setError("");setResult(null);setSaved(false)}} placeholder="Paste a product link" required/>
      {url&&!loading&&<button type="button" aria-label="Clear product URL" onClick={()=>{setUrl("");setError("");setResult(null);setSaved(false);document.getElementById("product-url")?.focus()}}><X size={15}/></button>}</div>
      {loading&&!saved?<button type="button" onClick={()=>task.current?.abort()}>Stop scan</button>:<button type="submit" disabled={loading||!url.trim()}>Run product audit <ArrowRight size={16}/></button>}</div>
    </form>
    <input ref={picker} type="file" hidden accept=".html,.htm,text/html" aria-label="Saved product HTML" onChange={e=>{void loadSnapshot(e.target.files?.[0]);e.target.value=""}}/>
    <div className={styles.options} hidden={denied}><button type="button" disabled={loading} onClick={()=>picker.current?.click()}><FileCode2 size={15}/>Use saved HTML</button><InfoTip title="Saved product page">Open the public product in your browser. Save it as HTML only with Ctrl+S or ⌘S. Choose the .html file here, up to 5 MB. Shopes reads the file in your browser without running its scripts.</InfoTip>
    {result&&!saved&&<small>Checked {new Date(result.checkedAt).toLocaleTimeString()} · Reused for 2 min</small>}</div>
    {loading&&<div className={styles.scanning} role="status"><LoaderCircle size={16} className={styles.spin}/>{saved?"Reading the saved listing…":"Checking "+host+"…"}</div>}
    {denied&&<div role="alert" className={styles.blocked}><div><ShieldCheck size={21}/><div><h2>{host||"This store"} declined the scan</h2><p>{error==="Access screen"?"Access screen":"HTTP "+error.match(/HTTP (\d+)/)?.[1]} · No live report. If you can view the listing, save the page as HTML with Ctrl+S or ⌘S.</p></div></div><div><button className="primary" onClick={()=>picker.current?.click()}>Analyze saved page</button><a href="#catalog">Import catalog <ArrowRight size={14}/></a></div></div>}
    {!loading&&!result&&!denied&&<div className={styles.coverage}>
    {[[ScanLine,"Search visibility","Title, description, canonical URL and Product schema."],[Photo,"Product images","Image count and alternative text in the page HTML."],[Tag,"Offer details","Price, currency, stock status and product identifiers."]].map(([Icon,title,copy])=>{const Glyph=Icon as typeof ScanLine;return <details key={String(title)}><summary><Glyph size={17}/>{String(title)}<ChevronRight size={14}/></summary><p>{String(copy)}</p></details>})}
    </div>}
  </section>}

          <div hidden={source!==2} className={styles.sourceCard}><p>Score up to 1,000 product rows locally. Your file is processed in this browser and is not uploaded to Shopes.</p>
            <label className={styles.fileDrop}>
              <input type="file" accept=".csv,.json,application/json,text/csv" onChange={(event) => { void importCatalog(event.target.files?.[0]); event.currentTarget.value = ""; }} />
              <span className={styles.uploadIcon}><FileUp size={20} /></span>
              <strong>Choose CSV or JSON</strong>
              <small>Maximum file size: 5 MB</small>
              <span className={styles.fileFormats}>TITLE · DESCRIPTION · PRICE · IMAGES · REVIEWS</span>
            </label>
            {catalog.length > 0 && <div className={styles.catalogNotice}><Check size={15} /> Imported {catalog.length} product{catalog.length === 1 ? "" : "s"} <span>· browser-only</span></div>}
          </div>
        </div>

        {source===0 && result && !saved && <Comparison product={result.product} competitors={result.competitors} checked={result.checkedAt}/>}
        {(source===0||source===2)&&error && !denied && <div className={styles.errorBanner} role="alert"><CircleAlert size={17} />{error}</div>}

        {source===2 && catalog.length > 0 && (
          <section className={styles.catalogSection}>
            <div className={styles.sectionHeading}><div><span className={styles.sectionKicker}>CATALOG OVERVIEW</span><h2>Imported products <span>{catalog.length}</span></h2></div><span className={styles.mutedText}>Select a row to inspect its score</span></div>
            <div className="line"><input type="search" aria-label="Search catalog" placeholder="Search product, brand or URL" value={query} onChange={e=>{filter(e.target.value);setPage(0)}}/><span>{matches.length} matches</span><button disabled={page===0} onClick={()=>setPage(page-1)}>Previous</button><span>{page+1} / {Math.max(1,Math.ceil(matches.length/25))}</span><button disabled={(page+1)*25>=matches.length} onClick={()=>setPage(page+1)}>Next</button></div><div className={styles.catalogTableWrap}><table className={styles.catalogTable}><thead><tr><th>Product</th><th>Price</th><th>SEO title</th><th>Score</th><th /></tr></thead><tbody>
              {matches.slice(page*25,page*25+25).map(({item,index}) => {
                const itemScore = scoreProduct(item).overall;
                return <tr key={item.id || index} className={selectedCatalogIndex === index ? styles.selectedRow : ""}><td><button type="button" className={styles.productSelect} onClick={() => { setSelectedCatalogIndex(index); setEditedTitle(""); setEditedDescription(""); }}>{item.title || "Untitled product"}<small>{item.url || "Catalog row " + (index + 1)}</small></button></td><td>{formatPrice(item)}</td><td>{item.title ? item.title.length + " chars" : "Missing"}</td><td><span className={styles.tableScore}>{itemScore}</span></td><td><button type="button" className={styles.inspectButton} onClick={() => { setSelectedCatalogIndex(index); setEditedTitle(""); setEditedDescription(""); }}>Inspect <ChevronRight size={13} /></button></td></tr>;
              })}
            </tbody></table></div>
            
          </section>
        )}

        {activeProduct && score && (
          <>
            <section className={styles.scoreSection}>
              <div className={styles.reportActions}><button onClick={()=>exportCSV("product-audit", [["Source","Product","URL","Category","Score","Weight","Detail"],...score.categories.map(c=>[source===2?"Catalog":saved?"Saved HTML":"Live page",activeProduct.title||"",activeProduct.url||"",c.label,c.score,c.weight,c.detail])])}><Download size={14}/>Export CSV</button></div>
              <div className={styles.scoreHero}>
                <div className={styles.scoreRing} style={{ background: "conic-gradient(#1469b8 " + score.overall * 3.6 + "deg, #e0eaf3 0deg)" }}><div><strong>{score.overall}</strong><span>/100</span></div></div>
                <div className={styles.scoreCopy}><span className={styles.sectionKicker}>{source===2 ? "CATALOG PRODUCT" : saved?"SAVED HTML · OFFLINE REPORT":"PRODUCT AUDIT RESULT"}</span><h2>{activeProduct.title || "Untitled product"} <InfoTip title="Analysis scope and limitations">
<p>Scores reflect fields detected in the HTML or catalog. Product images count explicit Product markup only. Missing markup does not prove a photo is absent. Missing fields lower the score. Coverage shows how much evidence was available. This check does not change the store or predict sales or rankings.</p>
{source===0&&result?.limitations?.length ? <ul>{result.limitations.map(item=><li key={item}>{item}</li>)}</ul>:null}
</InfoTip></h2><p>{activeProduct.url || (source===0&&saved?"Saved listing":"Imported catalog record")}{activeProduct.brand ? " · " + activeProduct.brand : ""}</p><div className={styles.scoreMeta}><span className={styles.scoreStatus}>{score.overall >= 80 ? "Strong readiness" : score.overall >= 60 ? "Needs optimization" : "Priority improvements"}</span><span><ShieldCheck size={13} /> Evidence coverage {score.coverage}%</span></div></div>
                <div className={styles.scoreStat}><span>Detected price</span><strong>{formatPrice(activeProduct)}</strong><small>{activeProduct.availability || "Availability not detected"}</small></div>
              </div>

              <div className={styles.categoryGrid}>
                {score.categories.map((category) => <article className={styles.categoryCard} key={category.key}><div className={styles.categoryHead}><span>{category.label}</span><strong>{category.score}<small>/100</small></strong></div><div className={styles.progressTrack}><span style={{ width: category.score + "%" }} /></div><p>{category.detail}</p><small className={styles.weightLabel}>WEIGHT {category.weight}%</small></article>)}
              </div>
            </section>

            <div className={styles.resultsGrid}>
              <section className={styles.panel}>
                <div className={styles.panelHeader}><div><span className={styles.sectionKicker}>OPTIMIZATION QUEUE</span><h2>What to fix next</h2></div><span className={styles.recommendationCount}>{recommendations.length} actions</span></div>
                <p className={styles.panelIntro}>Rule-based recommendations grounded in detected page data. Drafts change this report only; they do not publish to your store.</p>
                <div className={styles.recommendationList}>
                  {recommendations.map((recommendation) => <article className={styles.recommendation} key={recommendation.id}>
                    <div className={styles.recommendationTop}><span className={priorityClass(recommendation.priority)}>{recommendation.priority}</span><span className={styles.recommendationCategory}>{recommendation.category}</span></div>
                    <h3>{recommendation.title}</h3><p>{recommendation.detail}</p>
                    {recommendation.draft && <div className={styles.draftBox}><span>Suggested draft</span><p>{recommendation.draft}</p><div className={styles.draftActions}><button type="button" onClick={() => applyDraft(recommendation)}><Check size={13} /> Use in preview</button><button type="button" onClick={() => void copyDraft(recommendation.draft!, recommendation.id)}><Clipboard size={13} /> {copied === recommendation.id ? "Copied" : "Copy"}</button></div></div>}
                  </article>)}
                </div>
              </section>

              <div className={styles.rightColumn}>
                <section className={styles.panel}>
                  <div className={styles.panelHeader}><div><span className={styles.sectionKicker}>ONE-CLICK DRAFTS</span><h2>Preview your edits</h2></div><Sparkles size={18} /></div>
                  <label className={styles.editLabel} htmlFor="draft-title">Product title</label><textarea id="draft-title" rows={2} value={editedTitle || activeProduct.title || ""} onChange={(event) => setEditedTitle(event.target.value)} placeholder="Product title draft" />
                  <label className={styles.editLabel} htmlFor="draft-description">Product description</label><textarea id="draft-description" rows={5} value={editedDescription || activeProduct.description || ""} onChange={(event) => setEditedDescription(event.target.value)} placeholder="Product description draft" />
                  <div className={styles.draftFooter}><span>Preview only</span>{(editedTitle||editedDescription)&&<button onClick={()=>{setEditedTitle("");setEditedDescription("");setCopied("")}}>Reset edits</button>}<button type="button" onClick={() => void copyDraft("Title: " + (editedTitle || activeProduct.title || "") + "\n\nDescription: " + (editedDescription || activeProduct.description || ""), "all-drafts")}><Clipboard size={13} />{copied === "all-drafts" ? "Copied" : "Copy drafts"}</button></div>
                </section>

                <section className={styles.panel}>
                  <div className={styles.panelHeader}><div><span className={styles.sectionKicker}>CUSTOMER SIGNALS</span><h2>Review overview</h2></div><TrendingUp size={18} /></div>
                  {sentiment ? <><div className={styles.sentimentBar}><span style={{ width: sentiment.positive + "%" }} /><i style={{ width: sentiment.negative + "%" }} /></div><div className={styles.sentimentLegend}><span><i className={styles.positiveDot} />Positive keyword signals <b>{sentiment.positive}%</b></span><span><i className={styles.negativeDot} />Negative keyword signals <b>{sentiment.negative}%</b></span></div><p className={styles.smallNote}>{sentiment.note}</p></> : <div className={styles.emptySignals}><BarChart3 size={22} /><strong>No review text available</strong><p>Upload a review_text/reviews column to see a basic keyword signal. A numeric rating alone is not sentiment analysis.</p></div>}
                  <div className={styles.reviewStats}><div><span>Average rating</span><strong>{typeof activeProduct.rating === "number" ? activeProduct.rating.toFixed(1) + " / 5" : "Not detected"}</strong></div><div><span>Review count</span><strong>{typeof activeProduct.reviewCount === "number" ? activeProduct.reviewCount.toLocaleString() : "Not detected"}</strong></div></div>
                </section>
              </div>
            </div>

          </>
        )}

        </main><SiteFooter/></>
  );
}
